"use strict";
var PlatformService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlatformService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const bcrypt = tslib_1.__importStar(require("bcryptjs"));
const node_crypto_1 = require("node:crypto");
const tenant_util_1 = require("../common/tenant.util");
const customers_service_1 = require("../crm/customers.service");
const hr_people_service_1 = require("../crm/hr-people.service");
const org_order_queues_service_1 = require("../crm/org-order-queues.service");
const org_order_statuses_service_1 = require("../crm/org-order-statuses.service");
const email_service_1 = require("../email/email.service");
const prisma_service_1 = require("../prisma/prisma.service");
let PlatformService = PlatformService_1 = class PlatformService {
    constructor(prisma, email, orgOrderStatuses, orgOrderQueues, customers, hrPeople) {
        this.prisma = prisma;
        this.email = email;
        this.orgOrderStatuses = orgOrderStatuses;
        this.orgOrderQueues = orgOrderQueues;
        this.customers = customers;
        this.hrPeople = hrPeople;
        this.logger = new common_1.Logger(PlatformService_1.name);
    }
    assertSuperAdmin(user) {
        if (user.systemRole !== 'super_admin') {
            throw new common_1.ForbiddenException('Super admin only');
        }
    }
    async listTenants() {
        const rows = await this.prisma.organization.findMany({
            where: { slug: { not: 'platform' } },
            include: {
                users: {
                    where: { systemRole: 'org_admin' },
                    orderBy: { createdAt: 'asc' },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        return rows.map((row) => {
            const admins = row.users.map((u) => this.toTenantUser(u));
            const ownerUser = row.users[0];
            const owner = ownerUser ? this.toTenantUser(ownerUser) : null;
            return {
                ...this.toTenant({
                    ...row,
                    ownerUserId: owner?.id,
                }),
                owner,
                admins,
                ownerTempPassword: ownerUser?.inviteTempPassword ?? null,
            };
        });
    }
    async getTenant(id) {
        const row = await this.prisma.organization.findFirst({
            where: { id, slug: { not: 'platform' } },
            include: {
                users: {
                    where: { systemRole: 'org_admin' },
                    orderBy: { createdAt: 'asc' },
                },
            },
        });
        if (!row) {
            return null;
        }
        return this.toTenant({
            ...row,
            ownerUserId: row.users[0]?.id,
        });
    }
    async getTenantOwner(tenantId) {
        const user = await this.prisma.user.findFirst({
            where: {
                organizationId: tenantId,
                systemRole: 'org_admin',
            },
            orderBy: { createdAt: 'asc' },
        });
        return user ? this.toTenantUser(user) : null;
    }
    async createTenant(input) {
        const slug = input.slug.trim().toLowerCase();
        if (slug === 'platform') {
            throw new common_1.BadRequestException('Reserved slug');
        }
        const existing = await this.prisma.organization.findUnique({ where: { slug } });
        if (existing) {
            throw new common_1.BadRequestException('Slug already in use');
        }
        const ownerEmail = input.owner.email.trim().toLowerCase();
        const additionalAdmins = input.additionalAdmins ?? [];
        const allEmails = [
            ownerEmail,
            ...additionalAdmins.map((a) => a.email.trim().toLowerCase()),
        ];
        if (new Set(allEmails).size !== allEmails.length) {
            throw new common_1.BadRequestException('Duplicate admin emails in request');
        }
        for (const email of allEmails) {
            const taken = await this.prisma.user.findUnique({ where: { email } });
            if (taken) {
                throw new common_1.BadRequestException(`Email already registered: ${email}`);
            }
        }
        const organization = await this.prisma.organization.create({
            data: {
                name: input.name.trim(),
                slug,
                plan: input.plan,
                status: 'onboarding',
                phone: input.owner.phone?.trim() || null,
            },
        });
        const owner = await this.createOrgAdminUser({
            organizationId: organization.id,
            name: input.owner.name.trim(),
            email: ownerEmail,
            companyName: input.name.trim(),
            slug,
        });
        const extraAdmins = [];
        for (const admin of additionalAdmins) {
            const created = await this.createOrgAdminUser({
                organizationId: organization.id,
                name: admin.name.trim(),
                email: admin.email.trim().toLowerCase(),
                companyName: input.name.trim(),
                slug,
            });
            extraAdmins.push(created);
        }
        await this.prisma.organization.update({
            where: { id: organization.id },
            data: { status: 'active' },
        });
        // COO PDF default sidebar depends on seeded statuses + queues on first login.
        await Promise.all([
            this.orgOrderStatuses.ensureSeeded(organization.id),
            this.orgOrderQueues.ensureSeeded(organization.id),
            this.customers.ensureDefaultPurchaseSegments(organization.id),
        ]);
        return {
            tenant: this.toTenant({
                ...organization,
                status: 'active',
                phone: organization.phone,
                ownerUserId: owner.userId,
            }),
            provision: {
                loginUrl: owner.loginUrl,
                email: owner.email,
                tempPassword: owner.tempPassword,
                emailSent: owner.emailSent,
                emailWarning: owner.emailWarning,
                additionalAdmins: extraAdmins.map((a) => ({
                    email: a.email,
                    emailSent: a.emailSent,
                    emailWarning: a.emailWarning,
                })),
            },
        };
    }
    async updateTenantStatus(id, status) {
        const row = await this.prisma.organization.findFirst({
            where: { id, slug: { not: 'platform' } },
        });
        if (!row) {
            throw new common_1.NotFoundException('Tenant not found');
        }
        const updated = await this.prisma.organization.update({
            where: { id },
            data: { status },
        });
        return this.toTenant(updated);
    }
    async addTenantAdmin(tenantId, input) {
        const org = await this.prisma.organization.findFirst({
            where: { id: tenantId, slug: { not: 'platform' } },
        });
        if (!org) {
            throw new common_1.NotFoundException('Tenant not found');
        }
        const email = input.email.trim().toLowerCase();
        const existing = await this.prisma.user.findUnique({ where: { email } });
        if (existing) {
            throw new common_1.BadRequestException('Email already registered');
        }
        const created = await this.createOrgAdminUser({
            organizationId: org.id,
            name: input.name.trim(),
            email,
            companyName: org.name,
            slug: org.slug,
        });
        return {
            userId: created.userId,
            email: created.email,
            tempPassword: created.tempPassword,
            loginUrl: created.loginUrl,
            emailSent: created.emailSent,
            emailWarning: created.emailWarning,
        };
    }
    async setTenantAdminStatus(tenantId, userId, status) {
        const user = await this.prisma.user.findFirst({
            where: { id: userId, organizationId: tenantId, systemRole: 'org_admin' },
        });
        if (!user) {
            throw new common_1.NotFoundException('Admin not found');
        }
        await this.prisma.user.update({
            where: { id: userId },
            data: { status },
        });
        return { userId, status };
    }
    async deleteTenant(id) {
        const org = await this.prisma.organization.findFirst({
            where: { id, slug: { not: 'platform' } },
        });
        if (!org) {
            throw new common_1.NotFoundException('Tenant not found');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.otpChallenge.deleteMany({ where: { organizationId: id } });
            await tx.lead.deleteMany({ where: { organizationId: id } });
            await tx.contact.deleteMany({ where: { organizationId: id } });
            await tx.company.deleteMany({ where: { organizationId: id } });
            await tx.deal.deleteMany({ where: { organizationId: id } });
            await tx.order.deleteMany({ where: { organizationId: id } });
            await tx.user.updateMany({ where: { organizationId: id }, data: { teamId: null, customRoleId: null } });
            await tx.team.deleteMany({ where: { organizationId: id } });
            await tx.permissionPreset.deleteMany({ where: { organizationId: id } });
            await tx.customRole.deleteMany({ where: { organizationId: id } });
            await tx.user.deleteMany({ where: { organizationId: id } });
            await tx.organization.delete({ where: { id } });
        });
        this.logger.log(`Deleted tenant ${org.name} (${org.slug})`);
        return { deleted: true, id };
    }
    async createOrgAdminUser(input) {
        const tempPassword = (0, node_crypto_1.randomBytes)(4).toString('hex') + 'A1!';
        const user = await this.prisma.user.create({
            data: {
                email: input.email,
                name: input.name,
                passwordHash: await bcrypt.hash(tempPassword, 12),
                inviteTempPassword: tempPassword,
                systemRole: 'org_admin',
                status: 'invited',
                organizationId: input.organizationId,
            },
        });
        await this.hrPeople.ensureEmployeeForUser(input.organizationId, {
            id: user.id,
            name: user.name,
            email: user.email,
        });
        const loginUrl = `${(0, tenant_util_1.tenantWebUrl)(input.slug)}/login`;
        if ((0, tenant_util_1.isEmailMockMode)()) {
            this.logger.warn(`[Admin provisioned] ${input.slug} — ${input.email} / temp: ${tempPassword} — ${loginUrl}`);
        }
        const emailResult = await this.email.sendTenantInviteEmail({
            to: input.email,
            ownerName: input.name,
            companyName: input.companyName,
            loginUrl,
            email: input.email,
            tempPassword,
            roleLabel: 'Organization Admin',
        });
        return {
            userId: user.id,
            email: input.email,
            tempPassword,
            loginUrl,
            emailSent: emailResult.sent,
            emailWarning: emailResult.error,
        };
    }
    toTenantUser(user) {
        return {
            id: user.id,
            organizationId: user.organizationId ?? '00000000-0000-4000-8000-000000000000',
            name: user.name,
            email: user.email,
            systemRole: user.systemRole,
            customRoleId: user.customRoleId ?? undefined,
            permissionGrants: user.permissionGrants,
            permissionDenies: user.permissionDenies,
            status: user.status,
            lastSeenAt: user.lastSeenAt?.toISOString(),
        };
    }
    toTenant(row) {
        return {
            id: row.id,
            name: row.name,
            slug: row.slug,
            plan: row.plan,
            status: row.status,
            phone: row.phone ?? null,
            ownerUserId: row.ownerUserId ?? '00000000-0000-4000-8000-000000000000',
            createdAt: row.createdAt.toISOString(),
        };
    }
};
exports.PlatformService = PlatformService;
exports.PlatformService = PlatformService = PlatformService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        email_service_1.EmailService,
        org_order_statuses_service_1.OrgOrderStatusesService,
        org_order_queues_service_1.OrgOrderQueuesService,
        customers_service_1.CustomersService,
        hr_people_service_1.HrPeopleService])
], PlatformService);
