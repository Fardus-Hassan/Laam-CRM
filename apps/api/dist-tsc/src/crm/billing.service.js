"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BillingService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("./notifications.service");
const PLAN_CATALOG = [
    {
        id: 'starter',
        name: 'Starter',
        monthlyBdt: 2999,
        yearlyBdt: 29990,
        smsCredits: 2000,
        orderQuota: 3000,
        userSeats: 5,
        features: ['Orders & CRM', 'Basic reports', '2 courier integrations', 'Email support'],
    },
    {
        id: 'pro',
        name: 'Pro',
        monthlyBdt: 4999,
        yearlyBdt: 49990,
        smsCredits: 5000,
        orderQuota: 10000,
        userSeats: 15,
        features: [
            'Everything in Starter',
            'Inventory & accounting',
            'Facebook lead sync',
            'Priority support',
        ],
        isPopular: true,
    },
    {
        id: 'enterprise',
        name: 'Enterprise',
        monthlyBdt: 9999,
        yearlyBdt: 99990,
        smsCredits: 15000,
        orderQuota: 50000,
        userSeats: 50,
        features: [
            'Everything in Pro',
            'Custom roles',
            'API access',
            'Dedicated account manager',
        ],
    },
];
let BillingService = class BillingService {
    constructor(prisma, notifications) {
        this.prisma = prisma;
        this.notifications = notifications;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
    }
    listPlans() {
        return PLAN_CATALOG;
    }
    async getOverview(organizationId) {
        const sub = await this.ensureSubscription(organizationId);
        const [paymentMethods, invoices, usersActive, ordersUsed] = await Promise.all([
            this.prisma.billingPaymentMethod.findMany({
                where: { organizationId },
                orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
            }),
            this.prisma.billingInvoice.findMany({
                where: { organizationId },
                orderBy: { date: 'desc' },
                take: 20,
            }),
            this.prisma.user.count({
                where: { organizationId, status: 'active' },
            }),
            this.prisma.order.count({
                where: {
                    organizationId,
                    deletedAt: null,
                    status: { not: 'incomplete' },
                    createdAt: { gte: sub.currentPeriodStart },
                },
            }),
        ]);
        const subscription = this.toSubscription(sub, usersActive, ordersUsed);
        const recentInvoices = invoices.map((i) => this.toInvoice(i));
        return {
            subscription,
            paymentMethods: paymentMethods.map((p) => this.toPaymentMethod(p)),
            recentInvoices,
            totalPaidBdt: recentInvoices
                .filter((i) => i.status === 'paid')
                .reduce((s, i) => s + i.amountBdt, 0),
            outstandingBdt: recentInvoices
                .filter((i) => i.status === 'pending' || i.status === 'overdue')
                .reduce((s, i) => s + i.amountBdt, 0),
        };
    }
    async listInvoices(organizationId) {
        const rows = await this.prisma.billingInvoice.findMany({
            where: { organizationId },
            orderBy: { date: 'desc' },
        });
        return rows.map((i) => this.toInvoice(i));
    }
    async recordCredits(organizationId, input) {
        if (!input.amountBdt || input.amountBdt < 100) {
            throw new common_1.BadRequestException('amountBdt must be at least 100');
        }
        if (input.paymentMethodId) {
            const pm = await this.prisma.billingPaymentMethod.findFirst({
                where: { id: input.paymentMethodId, organizationId },
            });
            if (!pm)
                throw new common_1.BadRequestException('Payment method not found');
        }
        const sub = await this.ensureSubscription(organizationId);
        // Record-only: ৳2 ≈ 1 SMS credit (matches mock heuristic).
        const creditsToAdd = Math.floor(input.amountBdt / 2);
        await this.prisma.orgBillingSubscription.update({
            where: { id: sub.id },
            data: { smsCredits: sub.smsCredits + creditsToAdd },
        });
        return this.getOverview(organizationId);
    }
    async createInvoice(organizationId, input) {
        const sub = await this.ensureSubscription(organizationId);
        const plan = (input.plan ?? sub.plan);
        const date = this.parseDate(input.date) ?? this.todayDateOnly();
        const dueDate = this.parseDate(input.dueDate) ??
            new Date(date.getTime() + 3 * 24 * 60 * 60 * 1000);
        const number = await this.nextInvoiceNumber(organizationId, date);
        const row = await this.prisma.billingInvoice.create({
            data: {
                organizationId,
                number,
                date,
                dueDate,
                amountBdt: input.amountBdt,
                status: input.status ?? 'pending',
                plan,
                periodLabel: input.periodLabel.trim(),
            },
        });
        const status = row.status ?? 'pending';
        if (status === 'pending' || status === 'overdue') {
            const dueLabel = row.dueDate.toISOString().slice(0, 10);
            this.notifications.notifySafe({
                organizationId,
                type: 'payment_due',
                title: `Invoice ${row.number} due`,
                body: `${row.periodLabel} · ৳${row.amountBdt} due ${dueLabel}`,
                href: '/dashboard/billing',
            });
        }
        return this.toInvoice(row);
    }
    async markInvoicePaid(organizationId, id) {
        const existing = await this.prisma.billingInvoice.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Invoice not found');
        const row = await this.prisma.billingInvoice.update({
            where: { id },
            data: { status: 'paid' },
        });
        return this.toInvoice(row);
    }
    async addPaymentMethod(organizationId, input) {
        const label = input.label?.trim();
        if (!label)
            throw new common_1.BadRequestException('Label is required');
        if (input.isDefault) {
            await this.prisma.billingPaymentMethod.updateMany({
                where: { organizationId },
                data: { isDefault: false },
            });
        }
        const count = await this.prisma.billingPaymentMethod.count({
            where: { organizationId },
        });
        const row = await this.prisma.billingPaymentMethod.create({
            data: {
                organizationId,
                type: input.type,
                label,
                lastFour: input.lastFour?.trim() || null,
                isDefault: input.isDefault ?? count === 0,
            },
        });
        return this.toPaymentMethod(row);
    }
    async listPlatformBilling() {
        const orgs = await this.prisma.organization.findMany({
            orderBy: { name: 'asc' },
            include: {
                billingSubscription: true,
                billingInvoices: {
                    where: { status: { in: ['pending', 'overdue', 'paid'] } },
                    orderBy: { date: 'desc' },
                    take: 20,
                },
            },
        });
        return orgs.map((org) => {
            const sub = org.billingSubscription;
            const plan = (sub?.plan ?? org.plan ?? 'Starter');
            const catalog = PLAN_CATALOG.find((p) => p.name === plan);
            const outstandingBdt = org.billingInvoices
                .filter((i) => i.status === 'pending' || i.status === 'overdue')
                .reduce((s, i) => s + i.amountBdt, 0);
            const lastPaid = org.billingInvoices.find((i) => i.status === 'paid');
            const status = org.status === 'suspended'
                ? 'suspended'
                : outstandingBdt > 0
                    ? 'past_due'
                    : 'active';
            return {
                tenantId: org.id,
                tenantName: org.name,
                plan,
                status,
                mrrBdt: sub?.amountBdt ?? catalog?.monthlyBdt ?? 0,
                lastPaymentDate: lastPaid
                    ? lastPaid.date.toISOString().slice(0, 10)
                    : undefined,
                outstandingBdt,
            };
        });
    }
    async ensureSubscription(organizationId) {
        const existing = await this.prisma.orgBillingSubscription.findUnique({
            where: { organizationId },
        });
        if (existing)
            return existing;
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { plan: true },
        });
        const planName = this.normalizePlan(org?.plan);
        const catalog = PLAN_CATALOG.find((p) => p.name === planName) ?? PLAN_CATALOG[0];
        const start = this.todayDateOnly();
        const end = this.addMonths(start, 1);
        return this.prisma.orgBillingSubscription.create({
            data: {
                organizationId,
                plan: catalog.name,
                status: 'active',
                billingCycle: 'monthly',
                currentPeriodStart: start,
                currentPeriodEnd: end,
                nextBillingDate: end,
                amountBdt: catalog.monthlyBdt,
                smsCredits: catalog.smsCredits,
                smsCreditsUsed: 0,
                orderQuota: catalog.orderQuota,
                userSeats: catalog.userSeats,
                autoRenew: true,
            },
        });
    }
    async nextInvoiceNumber(organizationId, date) {
        const ym = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
        const base = `LAAM-${ym}`;
        const count = await this.prisma.billingInvoice.count({
            where: { organizationId, number: { startsWith: base } },
        });
        return count === 0 ? base : `${base}-${count + 1}`;
    }
    toSubscription(row, usersActive, ordersUsed) {
        return {
            plan: this.normalizePlan(row.plan),
            status: row.status,
            billingCycle: row.billingCycle,
            currentPeriodStart: row.currentPeriodStart.toISOString().slice(0, 10),
            currentPeriodEnd: row.currentPeriodEnd.toISOString().slice(0, 10),
            nextBillingDate: row.nextBillingDate.toISOString().slice(0, 10),
            amountBdt: row.amountBdt,
            smsCredits: row.smsCredits,
            smsCreditsUsed: row.smsCreditsUsed,
            orderQuota: row.orderQuota,
            ordersUsed,
            userSeats: row.userSeats,
            usersActive,
            autoRenew: row.autoRenew,
        };
    }
    toInvoice(row) {
        return {
            id: row.id,
            number: row.number,
            date: row.date.toISOString().slice(0, 10),
            dueDate: row.dueDate.toISOString().slice(0, 10),
            amountBdt: row.amountBdt,
            status: row.status,
            plan: this.normalizePlan(row.plan),
            periodLabel: row.periodLabel,
            pdfUrl: row.pdfUrl ?? undefined,
        };
    }
    toPaymentMethod(row) {
        return {
            id: row.id,
            type: row.type,
            label: row.label,
            lastFour: row.lastFour ?? undefined,
            isDefault: row.isDefault,
        };
    }
    normalizePlan(plan) {
        if (plan === 'Pro' || plan === 'Enterprise' || plan === 'Starter')
            return plan;
        return 'Starter';
    }
    parseDate(value) {
        if (!value?.trim())
            return null;
        const d = new Date(`${value.trim().slice(0, 10)}T00:00:00.000Z`);
        if (Number.isNaN(d.getTime())) {
            throw new common_1.BadRequestException('Invalid date');
        }
        return d;
    }
    todayDateOnly() {
        const n = new Date();
        return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
    }
    addMonths(d, months) {
        const next = new Date(d);
        next.setUTCMonth(next.getUTCMonth() + months);
        return next;
    }
};
exports.BillingService = BillingService;
exports.BillingService = BillingService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService])
], BillingService);
