"use strict";
var OtpService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.OtpService = void 0;
const tslib_1 = require("tslib");
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const bcrypt = tslib_1.__importStar(require("bcryptjs"));
const types_1 = require("@laam/types");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const notifications_service_1 = require("../crm/notifications.service");
const email_service_1 = require("../email/email.service");
const prisma_service_1 = require("../prisma/prisma.service");
const OTP_TTL_MS = 5 * 60_000;
const RESEND_COOLDOWN_MS = 60_000;
const MAX_ATTEMPTS = 5;
let OtpService = OtpService_1 = class OtpService {
    constructor(prisma, email, notifications, permissionResolver) {
        this.prisma = prisma;
        this.email = email;
        this.notifications = notifications;
        this.permissionResolver = permissionResolver;
        this.logger = new common_1.Logger(OtpService_1.name);
    }
    generateCode() {
        return String((0, node_crypto_1.randomInt)(100000, 999999));
    }
    async createChallenge(input) {
        const email = input.email.trim().toLowerCase();
        const existing = await this.prisma.otpChallenge.findFirst({
            where: {
                email,
                purpose: input.purpose,
                consumedAt: null,
                expiresAt: { gt: new Date() },
            },
            orderBy: { createdAt: 'desc' },
        });
        if (existing && existing.resendAfter > new Date()) {
            throw new common_1.HttpException('Wait 1 minute before requesting another OTP', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        let userName = null;
        if (input.userId) {
            const user = await this.prisma.user.findUnique({
                where: { id: input.userId },
                select: { name: true },
            });
            userName = user?.name ?? null;
        }
        const code = this.generateCode();
        const now = new Date();
        const challenge = await this.prisma.otpChallenge.create({
            data: {
                purpose: input.purpose,
                email,
                userId: input.userId,
                organizationId: input.organizationId ?? undefined,
                codeHash: await bcrypt.hash(code, 10),
                relayCode: input.delivery === 'admin_inbox' ? code : null,
                expiresAt: new Date(now.getTime() + OTP_TTL_MS),
                resendAfter: new Date(now.getTime() + RESEND_COOLDOWN_MS),
                delivery: input.delivery,
            },
        });
        await this.deliverOtp({
            delivery: input.delivery,
            email,
            purpose: input.purpose,
            code,
            organizationId: input.organizationId,
            userName,
        });
        return {
            challengeId: challenge.id,
            code,
            expiresAt: challenge.expiresAt,
            resendAfter: challenge.resendAfter,
            delivery: input.delivery,
        };
    }
    async resend(challengeId) {
        const previous = await this.prisma.otpChallenge.findUnique({ where: { id: challengeId } });
        if (!previous || previous.consumedAt) {
            throw new common_1.NotFoundException('OTP challenge not found');
        }
        if (previous.resendAfter > new Date()) {
            throw new common_1.HttpException('Wait 1 minute before resending OTP', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        return this.createChallenge({
            purpose: previous.purpose,
            email: previous.email,
            userId: previous.userId ?? undefined,
            organizationId: previous.organizationId,
            delivery: previous.delivery,
        });
    }
    async verify(input) {
        const email = input.email.trim().toLowerCase();
        const challenge = await this.prisma.otpChallenge.findFirst({
            where: {
                email,
                purpose: input.purpose,
                consumedAt: null,
            },
            orderBy: { createdAt: 'desc' },
        });
        if (!challenge) {
            throw new common_1.BadRequestException('Invalid or expired OTP');
        }
        if (challenge.expiresAt < new Date()) {
            throw new common_1.BadRequestException('OTP expired');
        }
        if (challenge.attempts >= MAX_ATTEMPTS) {
            throw new common_1.BadRequestException('Too many OTP attempts');
        }
        const valid = await bcrypt.compare(input.code, challenge.codeHash);
        if (!valid) {
            await this.prisma.otpChallenge.update({
                where: { id: challenge.id },
                data: { attempts: { increment: 1 } },
            });
            throw new common_1.BadRequestException('Invalid OTP');
        }
        await this.prisma.otpChallenge.update({
            where: { id: challenge.id },
            data: { consumedAt: new Date(), relayCode: null },
        });
        return {
            challengeId: challenge.id,
            userId: challenge.userId,
            organizationId: challenge.organizationId,
        };
    }
    async listAdminInbox(organizationId) {
        const rows = await this.prisma.otpChallenge.findMany({
            where: {
                organizationId,
                delivery: 'admin_inbox',
                consumedAt: null,
                expiresAt: { gt: new Date() },
            },
            include: {
                user: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return rows.map((row) => ({
            id: row.id,
            email: row.email,
            userName: row.user?.name ?? null,
            purpose: row.purpose,
            delivery: row.delivery,
            relayCode: row.relayCode,
            expiresAt: row.expiresAt.toISOString(),
            resendAfter: row.resendAfter.toISOString(),
            attempts: row.attempts,
            createdAt: row.createdAt.toISOString(),
        }));
    }
    async deliverOtp(input) {
        if (input.delivery === 'admin_inbox') {
            this.logger.warn(`[Admin OTP inbox] ${input.purpose} for ${input.email} (org: ${input.organizationId ?? 'n/a'})`);
            this.notifyOrgAdminsOfInboxOtp(input);
            return;
        }
        await this.email.sendOtpEmail(input.email, input.code, input.purpose);
    }
    /** Live bell for Staff OTP inbox holders — code stays in the inbox only. */
    notifyOrgAdminsOfInboxOtp(input) {
        if (!input.organizationId)
            return;
        const purposeLabel = types_1.OTP_PURPOSE_LABELS[input.purpose] ?? input.purpose;
        const who = input.userName?.trim() || input.email;
        void this.prisma.user
            .findMany({
            where: {
                organizationId: input.organizationId,
                status: { in: ['active', 'invited'] },
            },
            include: { customRole: true },
        })
            .then(async (users) => {
            const admins = [];
            for (const user of users) {
                const permissions = await this.permissionResolver.resolveFromUserRow(user);
                if (permissions.includes('security.otp_inbox'))
                    admins.push(user);
            }
            await Promise.all(admins.map((admin) => this.notifications.create({
                organizationId: input.organizationId,
                userId: admin.id,
                type: 'system',
                title: `Staff OTP: ${purposeLabel}`,
                body: `${who} needs a ${purposeLabel.toLowerCase()} code. Open Security → Staff OTP inbox.`,
                href: '/dashboard/settings/security',
            })));
        })
            .catch((err) => {
            this.logger.warn(`Admin OTP notification failed: ${err instanceof Error ? err.message : String(err)}`);
        });
    }
};
exports.OtpService = OtpService;
exports.OtpService = OtpService = OtpService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        email_service_1.EmailService,
        notifications_service_1.NotificationsService,
        permission_resolver_service_1.PermissionResolverService])
], OtpService);
