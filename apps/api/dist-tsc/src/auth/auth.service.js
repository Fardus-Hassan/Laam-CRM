"use strict";
var AuthService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const bcrypt = tslib_1.__importStar(require("bcryptjs"));
const types_1 = require("@laam/types");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const customer_access_acl_1 = require("../common/customer-access-acl");
const order_access_acl_1 = require("../common/order-access-acl");
const tenant_util_1 = require("../common/tenant.util");
const attendance_daily_util_1 = require("../crm/attendance-daily.util");
const notifications_service_1 = require("../crm/notifications.service");
const prisma_service_1 = require("../prisma/prisma.service");
const otp_service_1 = require("./otp.service");
const user_agent_util_1 = require("./user-agent.util");
let AuthService = AuthService_1 = class AuthService {
    constructor(prisma, jwt, otp, permissionResolver, notifications) {
        this.prisma = prisma;
        this.jwt = jwt;
        this.otp = otp;
        this.permissionResolver = permissionResolver;
        this.notifications = notifications;
        this.logger = new common_1.Logger(AuthService_1.name);
    }
    emitSafe(task) {
        void task.catch((error) => {
            this.logger.warn(`Notification emit failed: ${error instanceof Error ? error.message : String(error)}`);
        });
    }
    async login(email, password, tenantSlug, deviceId, meta) {
        if (!deviceId?.trim()) {
            throw new common_1.BadRequestException('Device id is required');
        }
        const user = await this.findUserWithOrg(email);
        if (!user || user.status === 'suspended') {
            await this.recordLoginAudit({
                organizationId: user?.organizationId ?? null,
                userId: user?.id ?? null,
                userName: user?.name ?? email,
                email,
                status: 'failed',
                deviceId,
                meta,
            });
            throw new common_1.UnauthorizedException('Invalid email or password');
        }
        if (await this.enforcePastLastWorkingDay(user)) {
            await this.recordLoginAudit({
                organizationId: user.organizationId,
                userId: user.id,
                userName: user.name,
                email,
                status: 'failed',
                deviceId,
                meta,
            });
            throw new common_1.UnauthorizedException('Invalid email or password');
        }
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
            await this.recordLoginAudit({
                organizationId: user.organizationId,
                userId: user.id,
                userName: user.name,
                email: user.email,
                status: 'failed',
                deviceId,
                meta,
            });
            if (user.organizationId) {
                try {
                    await this.notifications.notifyUsersWithPermission({
                        organizationId: user.organizationId,
                        type: 'failed_login',
                        title: 'Failed login attempt',
                        body: `Someone tried to sign in as ${user.email} with an incorrect password.`,
                        href: '/dashboard/users',
                    });
                }
                catch (error) {
                    this.logger.warn(`Failed-login notify failed: ${error instanceof Error ? error.message : String(error)}`);
                }
            }
            throw new common_1.UnauthorizedException('Invalid email or password');
        }
        this.assertLoginContext(user, tenantSlug);
        const trimmedDeviceId = deviceId.trim();
        const trusted = await this.prisma.trustedDevice.findUnique({
            where: {
                userId_deviceId: { userId: user.id, deviceId: trimmedDeviceId },
            },
        });
        // Org / platform admins own the staff OTP inbox — they cannot open it
        // until they are signed in, and their own code is not stored there.
        if (trusted || this.skipsNewDeviceOtp(user)) {
            if (!trusted) {
                await this.prisma.trustedDevice.upsert({
                    where: {
                        userId_deviceId: { userId: user.id, deviceId: trimmedDeviceId },
                    },
                    create: { userId: user.id, deviceId: trimmedDeviceId },
                    update: { trustedAt: new Date() },
                });
            }
            const session = await this.issueLoginSession(user);
            await this.recordLoginAudit({
                organizationId: user.organizationId,
                userId: user.id,
                userName: user.name,
                email: user.email,
                status: 'success',
                deviceId,
                meta,
            });
            return session;
        }
        const delivery = this.otpDeliveryForUser(user);
        const challenge = await this.otp.createChallenge({
            purpose: 'new_device',
            email: user.email,
            userId: user.id,
            organizationId: user.organizationId,
            delivery,
        });
        // Email delivery: notify the user. Admin-inbox OTPs notify org admins from OtpService.
        if (user.organizationId && delivery === 'email') {
            this.emitSafe(this.notifications.create({
                organizationId: user.organizationId,
                userId: user.id,
                type: 'system',
                title: 'New device verification',
                body: 'A sign-in from a new device needs your verification code.',
                href: '/dashboard/settings/security',
            }));
        }
        return {
            requiresDeviceOtp: true,
            email: user.email,
            ...this.toOtpChallengeResponse(challenge),
        };
    }
    async loginVerifyDevice(email, deviceId, code, tenantSlug, meta) {
        if (!deviceId?.trim()) {
            throw new common_1.BadRequestException('Device id is required');
        }
        const user = await this.findUserWithOrg(email);
        if (!user || user.status === 'suspended') {
            throw new common_1.UnauthorizedException('Invalid request');
        }
        if (await this.enforcePastLastWorkingDay(user)) {
            throw new common_1.UnauthorizedException({
                code: 'USER_SUSPENDED',
                message: 'This account is suspended',
            });
        }
        this.assertLoginContext(user, tenantSlug);
        await this.otp.verify({ email: user.email, purpose: 'new_device', code });
        await this.prisma.trustedDevice.upsert({
            where: { userId_deviceId: { userId: user.id, deviceId: deviceId.trim() } },
            create: { userId: user.id, deviceId: deviceId.trim() },
            update: { trustedAt: new Date() },
        });
        const session = await this.issueLoginSession(user);
        await this.recordLoginAudit({
            organizationId: user.organizationId,
            userId: user.id,
            userName: user.name,
            email: user.email,
            status: 'success',
            deviceId,
            meta,
        });
        return session;
    }
    async getSession(userId) {
        const user = await this.findUserWithOrgById(userId);
        if (!user || user.status === 'suspended') {
            return null;
        }
        if (await this.enforcePastLastWorkingDay(user)) {
            return null;
        }
        return this.toSession(user);
    }
    async forgotPassword(email, tenantSlug) {
        const user = await this.findUserWithOrg(email);
        if (!user) {
            throw new common_1.NotFoundException('No account found for this email on this company');
        }
        this.assertLoginContext(user, tenantSlug);
        const delivery = this.otpDeliveryForUser(user);
        const challenge = await this.otp.createChallenge({
            purpose: 'forgot_password',
            email: user.email,
            userId: user.id,
            organizationId: user.organizationId,
            delivery,
        });
        // Email delivery: notify the user. Admin-inbox OTPs notify org admins from OtpService.
        if (user.organizationId && delivery === 'email') {
            this.emitSafe(this.notifications.create({
                organizationId: user.organizationId,
                userId: user.id,
                type: 'system',
                title: 'Password reset requested',
                body: 'A verification code was sent to reset your password. If this was not you, contact an admin.',
                href: '/dashboard/settings/security',
            }));
        }
        return {
            found: true,
            ...this.toOtpChallengeResponse(challenge),
            message: 'Verification code sent',
        };
    }
    async verifyForgotPasswordCode(email, code) {
        const normalizedEmail = email.trim().toLowerCase();
        const user = await this.findUserWithOrg(normalizedEmail);
        if (!user) {
            throw new common_1.NotFoundException('No account found for this email on this company');
        }
        await this.otp.verify({ email: normalizedEmail, purpose: 'forgot_password', code });
        const resetToken = this.jwt.sign({ sub: user.id, email: user.email, purpose: 'forgot_reset' }, { expiresIn: '10m' });
        return { resetToken, message: 'Code verified' };
    }
    async resetPasswordWithToken(resetToken, newPassword) {
        let payload;
        try {
            payload = this.jwt.verify(resetToken);
        }
        catch {
            throw new common_1.UnauthorizedException('Reset session expired or invalid — verify OTP again');
        }
        if (payload.purpose !== 'forgot_reset' || !payload.sub) {
            throw new common_1.UnauthorizedException('Invalid reset token');
        }
        const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
        if (!user) {
            throw new common_1.UnauthorizedException('Invalid reset token');
        }
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash: await bcrypt.hash(newPassword, 12),
                inviteTempPassword: null,
            },
        });
        return { message: 'Password updated' };
    }
    async resendOtp(challengeId) {
        const challenge = await this.otp.resend(challengeId);
        return {
            ...this.toOtpChallengeResponse(challenge),
            message: 'OTP resent',
        };
    }
    async resetPassword(email, code, newPassword) {
        await this.otp.verify({ email, purpose: 'forgot_password', code });
        const user = await this.prisma.user.findUnique({
            where: { email: email.trim().toLowerCase() },
        });
        if (!user) {
            throw new common_1.UnauthorizedException('Invalid request');
        }
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash: await bcrypt.hash(newPassword, 12),
                inviteTempPassword: null,
            },
        });
        return { message: 'Password updated' };
    }
    async changePassword(userId, currentPassword, newPassword) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new common_1.UnauthorizedException();
        }
        const valid = await bcrypt.compare(currentPassword, user.passwordHash);
        if (!valid) {
            throw new common_1.UnauthorizedException('Current password is incorrect');
        }
        const challenge = await this.otp.createChallenge({
            purpose: 'change_password',
            email: user.email,
            userId: user.id,
            organizationId: user.organizationId,
            delivery: this.otpDeliveryForUser(user),
        });
        return {
            requiresOtp: true,
            ...this.toOtpChallengeResponse(challenge),
        };
    }
    async confirmChangePassword(userId, code, newPassword) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new common_1.UnauthorizedException();
        }
        await this.otp.verify({ email: user.email, purpose: 'change_password', code });
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash: await bcrypt.hash(newPassword, 12),
                inviteTempPassword: null,
            },
        });
        return { message: 'Password updated' };
    }
    async verifyDevice(userId, deviceId, code, email) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new common_1.UnauthorizedException();
        }
        await this.otp.verify({ email, purpose: 'new_device', code });
        await this.prisma.trustedDevice.upsert({
            where: { userId_deviceId: { userId, deviceId } },
            create: { userId, deviceId },
            update: { trustedAt: new Date() },
        });
        return { message: 'Device trusted' };
    }
    async requestDeviceOtp(userId) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new common_1.UnauthorizedException();
        }
        const challenge = await this.otp.createChallenge({
            purpose: 'new_device',
            email: user.email,
            userId: user.id,
            organizationId: user.organizationId,
            delivery: this.otpDeliveryForUser(user),
        });
        return this.toOtpChallengeResponse(challenge);
    }
    listOtpInbox(organizationId) {
        return this.otp.listAdminInbox(organizationId);
    }
    resolveOtpCopyToken(token) {
        let payload;
        try {
            payload = this.jwt.verify(token);
        }
        catch {
            throw new common_1.UnauthorizedException('Copy link expired or invalid');
        }
        if (payload.purpose !== 'otp_copy' || !payload.code) {
            throw new common_1.UnauthorizedException('Invalid copy link');
        }
        return {
            code: payload.code,
            email: payload.email ?? null,
        };
    }
    signToken(user) {
        return this.jwt.sign({
            sub: user.id,
            email: user.email,
            role: user.systemRole,
            organizationId: user.organizationId,
        });
    }
    async recordLoginAudit(input) {
        try {
            const ua = input.meta?.userAgent?.trim();
            const device = ua
                ? (0, user_agent_util_1.summarizeUserAgent)(ua)
                : (0, user_agent_util_1.summarizeUserAgent)(`device:${input.deviceId.trim().slice(0, 64)}`);
            await this.prisma.loginAudit.create({
                data: {
                    organizationId: input.organizationId,
                    userId: input.userId,
                    userName: input.userName,
                    email: input.email.trim().toLowerCase(),
                    ip: input.meta?.ip?.trim() || 'unknown',
                    device,
                    status: input.status,
                },
            });
        }
        catch (error) {
            this.logger.warn(`Login audit failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async issueLoginSession(user) {
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                lastSeenAt: new Date(),
                status: user.status === 'invited' ? 'active' : undefined,
            },
        });
        const session = await this.toSession({
            ...user,
            status: user.status === 'invited' ? 'active' : user.status,
        });
        const accessToken = this.signToken(user);
        return { ...session, accessToken };
    }
    toOtpChallengeResponse(challenge) {
        return {
            challengeId: challenge.challengeId,
            expiresAt: challenge.expiresAt.toISOString(),
            resendAfter: challenge.resendAfter.toISOString(),
            delivery: challenge.delivery,
            message: this.deliveryMessage(challenge.delivery),
            devOtp: (0, tenant_util_1.isEmailMockMode)() ? challenge.code : undefined,
        };
    }
    deliveryMessage(delivery) {
        if (delivery === 'admin_inbox') {
            return 'Contact your Organization Admin — the OTP is in their Security inbox.';
        }
        return 'Check your email for the verification code.';
    }
    /**
     * If linked employee last working day has passed, deactivate + suspend and
     * return true so callers reject the session / login.
     */
    async enforcePastLastWorkingDay(user) {
        if (!user.organizationId || user.status === 'suspended')
            return false;
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: {
                organizationId: user.organizationId,
                userId: user.id,
                lastWorkingDate: { not: null },
            },
            select: { id: true, lastWorkingDate: true, isActive: true },
        });
        if (!employee?.lastWorkingDate)
            return false;
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (!(0, attendance_daily_util_1.isPastLastWorkingDay)(employee.lastWorkingDate, today))
            return false;
        await Promise.all([
            this.prisma.user.updateMany({
                where: {
                    id: user.id,
                    organizationId: user.organizationId,
                    status: { in: ['active', 'invited'] },
                },
                data: { status: 'suspended' },
            }),
            this.prisma.attendanceEmployee.updateMany({
                where: {
                    id: employee.id,
                    organizationId: user.organizationId,
                    isActive: true,
                },
                data: { isActive: false },
            }),
        ]);
        return true;
    }
    async findUserWithOrg(email) {
        return this.prisma.user.findUnique({
            where: { email: email.trim().toLowerCase() },
            include: { organization: true, customRole: true },
        });
    }
    async findUserWithOrgById(userId) {
        return this.prisma.user.findUnique({
            where: { id: userId },
            include: { organization: true, customRole: true },
        });
    }
    assertLoginContext(user, tenantSlug) {
        if (user.systemRole === 'super_admin') {
            if (tenantSlug) {
                throw new common_1.ForbiddenException('Super admin must sign in on the platform domain');
            }
            return;
        }
        if (!tenantSlug) {
            throw new common_1.ForbiddenException('Use your company subdomain to sign in');
        }
        if (!user.organization || user.organization.slug !== tenantSlug) {
            throw new common_1.ForbiddenException('This account does not belong to this company');
        }
        if (user.organization.status === 'suspended') {
            throw new common_1.ForbiddenException('This company account is suspended');
        }
    }
    skipsNewDeviceOtp(user) {
        return user.systemRole === 'org_admin' || user.systemRole === 'super_admin';
    }
    otpDeliveryForUser(user) {
        if (this.skipsNewDeviceOtp(user)) {
            return 'email';
        }
        return 'admin_inbox';
    }
    async toSession(user) {
        const organization = user.organization ?? {
            id: '00000000-0000-4000-8000-000000000001',
            name: 'Laam Platform',
            slug: 'platform',
            plan: 'Enterprise',
        };
        const permissions = await this.permissionResolver.resolveFromUserRow(user);
        const systemRole = user.systemRole;
        const orderAccess = systemRole === 'org_admin' || systemRole === 'super_admin'
            ? { restricted: false, allowedSlugs: [] }
            : (0, order_access_acl_1.orderAccessFromRoleRow)(user.customRole ?? null);
        const customerAccess = systemRole === 'org_admin' || systemRole === 'super_admin'
            ? { assignedOnly: false }
            : (0, customer_access_acl_1.customerAccessFromRoleRow)(user.customRole ?? null);
        const customTemplate = user.customRole?.dashboardTemplate;
        const knownTemplates = new Set([
            'platform',
            'executive',
            'sales_head',
            'team_leader',
            'agent',
            'marketing',
            'support',
            'finance',
            'default',
        ]);
        const dashboardTemplate = customTemplate && knownTemplates.has(customTemplate)
            ? customTemplate
            : types_1.ROLE_DASHBOARD_TEMPLATE[systemRole];
        let avatarUrl;
        if (user.organizationId) {
            const employee = await this.prisma.attendanceEmployee.findFirst({
                where: {
                    organizationId: user.organizationId,
                    userId: user.id,
                    isActive: true,
                },
                select: { imageUrl: true },
            });
            const url = employee?.imageUrl?.trim();
            if (url)
                avatarUrl = url;
        }
        return {
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: systemRole,
                organizationId: organization.id,
                ...(avatarUrl ? { avatarUrl } : {}),
                customRoleId: user.customRoleId ?? undefined,
                customRoleName: user.customRole?.name?.trim() || undefined,
                dashboardTemplate,
                permissionGrants: user.permissionGrants,
                permissionDenies: user.permissionDenies,
                permissions,
                orderAccess,
                customerAccess,
            },
            organization: {
                id: organization.id,
                name: organization.name,
                slug: organization.slug,
                plan: organization.plan,
                branding: (() => {
                    const raw = 'branding' in organization ? organization.branding : undefined;
                    if (!raw || typeof raw !== 'object') {
                        return undefined;
                    }
                    const branding = raw;
                    if (!branding.colors && !branding.logos?.light && !branding.logos?.dark) {
                        return undefined;
                    }
                    return branding;
                })(),
            },
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = AuthService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        otp_service_1.OtpService,
        permission_resolver_service_1.PermissionResolverService,
        notifications_service_1.NotificationsService])
], AuthService);
