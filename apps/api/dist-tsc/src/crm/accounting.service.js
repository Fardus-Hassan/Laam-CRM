"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountingService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const crypto_1 = require("crypto");
const zoned_date_range_1 = require("../common/zoned-date-range");
const prisma_service_1 = require("../prisma/prisma.service");
const accounting_coa_1 = require("./accounting-coa");
let AccountingService = class AccountingService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
    }
    async ensureChartOfAccounts(organizationId) {
        const count = await this.prisma.accountingAccount.count({
            where: { organizationId },
        });
        if (count > 0)
            return;
        await this.prisma.accountingAccount.createMany({
            data: accounting_coa_1.STANDARD_COA.map((a) => ({
                organizationId,
                code: a.code,
                name: a.name,
                type: a.type,
                isActive: true,
                isSystem: true,
                cashKind: a.cashKind,
            })),
            skipDuplicates: true,
        });
    }
    async listChartOfAccounts(organizationId) {
        await this.ensureChartOfAccounts(organizationId);
        const accounts = await this.prisma.accountingAccount.findMany({
            where: { organizationId },
            orderBy: { code: 'asc' },
        });
        const balances = await this.accountBalances(organizationId);
        return {
            items: accounts.map((a) => ({
                id: a.id,
                code: a.code,
                name: a.name,
                type: a.type,
                balance: balances.balances.get(a.code) ?? 0,
                isActive: a.isActive,
            })),
        };
    }
    async createAccount(organizationId, input) {
        await this.ensureChartOfAccounts(organizationId);
        const code = input.code.trim();
        const name = input.name.trim();
        if (!code || !name) {
            throw new common_1.BadRequestException('Code and name are required');
        }
        try {
            const created = await this.prisma.accountingAccount.create({
                data: {
                    organizationId,
                    code,
                    name,
                    type: input.type,
                    isActive: true,
                    isSystem: false,
                },
            });
            return {
                id: created.id,
                code: created.code,
                name: created.name,
                type: created.type,
                balance: 0,
                isActive: created.isActive,
            };
        }
        catch {
            throw new common_1.BadRequestException('Account code already exists');
        }
    }
    async setAccountActive(organizationId, id, isActive) {
        const existing = await this.prisma.accountingAccount.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Account not found');
        if (existing.isSystem && !isActive) {
            throw new common_1.BadRequestException('System accounts cannot be deactivated');
        }
        const updated = await this.prisma.accountingAccount.update({
            where: { id },
            data: { isActive },
        });
        const balances = await this.accountBalances(organizationId);
        return {
            id: updated.id,
            code: updated.code,
            name: updated.name,
            type: updated.type,
            balance: balances.balances.get(updated.code) ?? 0,
            isActive: updated.isActive,
        };
    }
    async getOverview(organizationId) {
        await this.ensureChartOfAccounts(organizationId);
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const { balances, typeByCode } = await this.accountBalances(organizationId);
        const month = await this.accountBalances(organizationId, {
            from: monthStart,
            to: now,
        });
        const totalIncome = this.sumByType(balances, 'income', typeByCode);
        const totalExpense = this.sumByType(balances, 'expense', typeByCode);
        const cashBalance = (balances.get('1000') ?? 0) +
            (balances.get('1010') ?? 0) +
            (balances.get('1020') ?? 0) +
            (balances.get('1030') ?? 0);
        const [receivables, payables, recent] = await Promise.all([
            this.listReceivables(organizationId),
            this.listPayables(organizationId),
            this.listLedger(organizationId, { page: 1, pageSize: 8 }),
        ]);
        return {
            totalIncome,
            totalExpense,
            netProfit: totalIncome - totalExpense,
            cashBalance,
            receivablesTotal: receivables.items
                .filter((r) => r.status !== 'collected')
                .reduce((s, r) => s + (r.amount - r.collectedAmount), 0),
            payablesTotal: payables.items
                .filter((p) => p.status !== 'paid')
                .reduce((s, p) => s + (p.amount - p.paidAmount), 0),
            incomeThisMonth: this.sumByType(month.balances, 'income', month.typeByCode),
            expenseThisMonth: this.sumByType(month.balances, 'expense', month.typeByCode),
            recentTransactions: recent.items,
        };
    }
    async listLedger(organizationId, query, options) {
        await this.ensureChartOfAccounts(organizationId);
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, query.pageSize ?? 20));
        const search = query.search?.trim();
        const timeZone = (0, zoned_date_range_1.resolveBusinessTimeZone)(query.tz);
        const fromDay = (0, zoned_date_range_1.parseCalendarDay)(query.dateFrom, timeZone);
        const toDay = (0, zoned_date_range_1.parseCalendarDay)(query.dateTo, timeZone);
        const where = {
            organizationId,
            status: 'posted',
            ...(fromDay || toDay
                ? {
                    entryDate: {
                        ...(fromDay ? { gte: (0, zoned_date_range_1.zonedStartOfDay)(fromDay, timeZone) } : {}),
                        ...(toDay ? { lte: (0, zoned_date_range_1.zonedEndOfDay)(toDay, timeZone) } : {}),
                    },
                }
                : {}),
            ...(search
                ? {
                    OR: [
                        { description: { contains: search, mode: 'insensitive' } },
                        { reference: { contains: search, mode: 'insensitive' } },
                        { category: { contains: search, mode: 'insensitive' } },
                    ],
                }
                : {}),
            ...(options?.categories?.length
                ? { category: { in: options.categories } }
                : {}),
        };
        const orderBy = [
            { entryDate: 'desc' },
            { postedAt: 'desc' },
        ];
        const types = options?.types;
        if (!types?.length) {
            const [total, rows, debitSum] = await Promise.all([
                this.prisma.accountingJournalEntry.count({ where }),
                this.prisma.accountingJournalEntry.findMany({
                    where,
                    include: { lines: true },
                    orderBy,
                    skip: (page - 1) * pageSize,
                    take: pageSize,
                }),
                this.prisma.accountingJournalLine.aggregate({
                    where: { journalEntry: where },
                    _sum: { debit: true },
                }),
            ]);
            return {
                items: rows.map((row) => this.journalToLedgerEntry(row)),
                total,
                page,
                pageSize,
                summary: {
                    totalAmount: Number(debitSum._sum.debit ?? 0),
                    count: total,
                },
            };
        }
        // Type (income/expense) is inferred from lines, so match before paginating
        // or a page of other journals hides the rows and skews totals. The DB
        // pre-filter is a superset of inferType; the exact match runs below.
        const typeSuperset = this.typeSupersetWhere(types);
        const candidates = await this.prisma.accountingJournalEntry.findMany({
            where: typeSuperset ? { AND: [where, typeSuperset] } : where,
            select: {
                id: true,
                sourceType: true,
                category: true,
                eventKey: true,
                lines: { select: { accountCode: true, debit: true, credit: true } },
            },
            orderBy,
        });
        const matched = candidates.filter((row) => types.includes(this.inferType(row)));
        const pageIds = matched
            .slice((page - 1) * pageSize, page * pageSize)
            .map((row) => row.id);
        const rows = pageIds.length
            ? await this.prisma.accountingJournalEntry.findMany({
                where: { organizationId, id: { in: pageIds } },
                include: { lines: true },
                orderBy,
            })
            : [];
        return {
            items: rows.map((row) => this.journalToLedgerEntry(row)),
            total: matched.length,
            page,
            pageSize,
            summary: {
                totalAmount: matched.reduce((s, row) => s + this.journalAmount(row.lines), 0),
                count: matched.length,
            },
        };
    }
    async listIncome(organizationId, query) {
        const filterCats = query.filter === 'order_sales'
            ? ['order_sales', 'cod_collection', 'bkash_payment']
            : query.filter === 'other'
                ? ['other_income', 'refund_reversal']
                : undefined;
        return this.listLedger(organizationId, this.withMonthFilter(query), {
            types: ['income'],
            categories: filterCats,
        });
    }
    async listExpenses(organizationId, query) {
        const filterCats = query.filter === 'courier'
            ? ['courier']
            : query.filter === 'ads'
                ? ['facebook_ads']
                : query.filter === 'other'
                    ? ['other_expense', 'salary', 'rent', 'utilities', 'packaging']
                    : undefined;
        return this.listLedger(organizationId, this.withMonthFilter(query), {
            types: ['expense'],
            categories: filterCats,
        });
    }
    async createIncome(organizationId, input, actorName) {
        await this.ensureChartOfAccounts(organizationId);
        const amount = Math.round(Number(input.amount) * 100) / 100;
        if (!(amount > 0))
            throw new common_1.BadRequestException('Amount must be positive');
        const cash = (0, accounting_coa_1.cashAccountForPaymentMethod)(input.paymentMethod);
        const credit = (0, accounting_coa_1.incomeCreditAccount)(input.category);
        const sourceId = (0, crypto_1.randomUUID)();
        const entryDate = new Date(input.date);
        const journalId = await this.postBalancedJournal(organizationId, {
            eventKey: `manual-income:${sourceId}`,
            sourceType: 'manual_income',
            sourceId,
            description: input.description.trim(),
            reference: input.reference?.trim() || input.relatedOrderId?.trim() || undefined,
            entryDate,
            category: input.category,
            paymentMethod: input.paymentMethod,
            lines: [
                {
                    accountCode: cash.code,
                    accountName: cash.name,
                    debit: amount,
                    credit: 0,
                },
                {
                    accountCode: credit.code,
                    accountName: credit.name,
                    debit: 0,
                    credit: amount,
                },
            ],
        });
        return {
            id: journalId,
            date: entryDate.toISOString(),
            type: 'income',
            category: input.category,
            description: input.description.trim(),
            amount,
            paymentMethod: input.paymentMethod,
            accountName: cash.name,
            reference: input.reference,
            relatedOrderId: input.relatedOrderId,
            createdByName: actorName,
            createdAt: new Date().toISOString(),
        };
    }
    async createExpense(organizationId, input, actorName) {
        await this.ensureChartOfAccounts(organizationId);
        const amount = Math.round(Number(input.amount) * 100) / 100;
        if (!(amount > 0))
            throw new common_1.BadRequestException('Amount must be positive');
        const cash = (0, accounting_coa_1.cashAccountForPaymentMethod)(input.paymentMethod);
        const debit = (0, accounting_coa_1.expenseDebitAccount)(input.category);
        const sourceId = (0, crypto_1.randomUUID)();
        const entryDate = new Date(input.date);
        // purchase_payment: pay down AP (Dr AP, Cr Cash) — not P&L
        const lines = input.category === 'purchase_payment'
            ? [
                {
                    accountCode: '2000',
                    accountName: accounting_coa_1.ACCOUNT_BY_CODE['2000'].name,
                    debit: amount,
                    credit: 0,
                },
                {
                    accountCode: cash.code,
                    accountName: cash.name,
                    debit: 0,
                    credit: amount,
                },
            ]
            : [
                {
                    accountCode: debit.code,
                    accountName: debit.name,
                    debit: amount,
                    credit: 0,
                },
                {
                    accountCode: cash.code,
                    accountName: cash.name,
                    debit: 0,
                    credit: amount,
                },
            ];
        const journalId = await this.postBalancedJournal(organizationId, {
            eventKey: `manual-expense:${sourceId}`,
            sourceType: 'manual_expense',
            sourceId,
            description: input.description.trim(),
            reference: input.reference?.trim() || input.relatedSupplier?.trim() || undefined,
            entryDate,
            category: input.category,
            paymentMethod: input.paymentMethod,
            lines,
        });
        return {
            id: journalId,
            date: entryDate.toISOString(),
            type: 'expense',
            category: input.category,
            description: input.description.trim(),
            amount,
            paymentMethod: input.paymentMethod,
            accountName: cash.name,
            reference: input.reference,
            relatedSupplier: input.relatedSupplier,
            createdByName: actorName,
            createdAt: new Date().toISOString(),
        };
    }
    /** Open COD/partial balances (sidebar badge). */
    async openReceivablesCount(organizationId) {
        const { items } = await this.listReceivables(organizationId);
        return items.length;
    }
    async listReceivables(organizationId) {
        const orders = await this.prisma.order.findMany({
            where: {
                organizationId,
                deletedAt: null,
                paymentStatus: { in: ['cod', 'partial'] },
                status: { notIn: ['cancelled', 'incomplete'] },
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
            select: {
                id: true,
                orderNumber: true,
                customerName: true,
                customerPhone: true,
                amount: true,
                paidAmount: true,
                paymentStatus: true,
                orderDate: true,
                createdAt: true,
            },
        });
        const items = [];
        for (const o of orders) {
            const due = o.amount - (o.paidAmount || 0);
            if (due <= 0.001)
                continue;
            const dueDate = o.orderDate ?? o.createdAt;
            const overdue = Date.now() - dueDate.getTime() > 7 * 24 * 60 * 60 * 1000;
            items.push({
                id: o.id,
                customerName: o.customerName,
                customerPhone: o.customerPhone ?? undefined,
                orderNumber: o.orderNumber,
                amount: o.amount,
                dueDate: dueDate.toISOString(),
                status: o.paymentStatus === 'partial'
                    ? 'partial'
                    : overdue
                        ? 'overdue'
                        : 'pending',
                collectedAmount: o.paidAmount || 0,
            });
        }
        return { items, total: items.length };
    }
    async listPayables(organizationId) {
        const purchases = await this.prisma.inventoryPurchase.findMany({
            where: {
                organizationId,
                paymentStatus: { in: ['unpaid', 'partial'] },
            },
            include: {
                supplier: { select: { name: true } },
                lines: { select: { quantity: true, unitCost: true } },
            },
            orderBy: { purchaseDate: 'desc' },
            take: 200,
        });
        const items = [];
        for (const p of purchases) {
            const amount = p.lines.reduce((s, l) => s + Number(l.unitCost) * l.quantity, 0);
            if (amount <= 0)
                continue;
            const dueDate = p.dueDate ?? p.purchaseDate;
            const overdue = Date.now() - dueDate.getTime() > 14 * 24 * 60 * 60 * 1000;
            items.push({
                id: p.id,
                supplierName: p.supplier?.name ?? 'Supplier',
                reference: p.purchaseNumber,
                amount,
                dueDate: dueDate.toISOString(),
                status: p.paymentStatus === 'partial'
                    ? 'partial'
                    : overdue
                        ? 'overdue'
                        : 'pending',
                paidAmount: 0,
                category: 'purchase',
            });
        }
        return { items, total: items.length };
    }
    async markReceivableCollected(organizationId, orderId, paymentMethod = 'cash') {
        const order = await this.prisma.order.findFirst({
            where: { id: orderId, organizationId, deletedAt: null },
        });
        if (!order)
            throw new common_1.NotFoundException('Receivable not found');
        const due = Math.round((order.amount - (order.paidAmount || 0)) * 100) / 100;
        if (due <= 0) {
            throw new common_1.BadRequestException('Nothing left to collect');
        }
        await this.postOrderCollection(organizationId, {
            orderId: order.id,
            orderNumber: order.orderNumber,
            amount: due,
            paidTo: order.amount,
            paymentMethod,
        });
        const now = new Date();
        await this.prisma.order.update({
            where: { id: order.id },
            data: {
                paidAmount: order.amount,
                paymentStatus: 'paid',
                paymentMethod,
            },
        });
        await this.prisma.orderPayment.upsert({
            where: {
                organizationId_orderId: { organizationId, orderId: order.id },
            },
            create: {
                organizationId,
                orderId: order.id,
                method: paymentMethod,
                status: 'reconciled',
                collectedAmount: order.amount,
                collectedAt: now,
                reconciledAt: now,
            },
            update: {
                method: paymentMethod,
                status: 'reconciled',
                collectedAmount: order.amount,
                collectedAt: now,
                reconciledAt: now,
            },
        });
        return {
            id: order.id,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            orderNumber: order.orderNumber,
            amount: order.amount,
            dueDate: (order.orderDate ?? order.createdAt).toISOString(),
            status: 'collected',
            collectedAmount: order.amount,
        };
    }
    /**
     * Post sales collection to GL (Dr cash/method, Cr Sales).
     * Idempotent on cumulative paid-to amount so ops payments and AR collect share keys.
     * COD as a method is treated as cash-in-hand (not AR) once money is collected.
     */
    async postOrderCollection(organizationId, input) {
        const amount = Math.round(Number(input.amount) * 100) / 100;
        if (!(amount > 0))
            return null;
        await this.ensureChartOfAccounts(organizationId);
        const method = input.paymentMethod === 'cod' ? 'cash' : input.paymentMethod || 'cash';
        const cash = (0, accounting_coa_1.cashAccountForPaymentMethod)(method);
        const paidTo = Math.round(Number(input.paidTo) * 100) / 100;
        return this.postBalancedJournal(organizationId, {
            eventKey: `ar-collect:${input.orderId}:paid-to:${paidTo}`,
            sourceType: 'order_collection',
            sourceId: input.orderId,
            description: `Collect ${input.orderNumber}`,
            reference: input.orderNumber,
            entryDate: new Date(),
            category: 'cod_collection',
            paymentMethod: method,
            lines: [
                {
                    accountCode: cash.code,
                    accountName: cash.name,
                    debit: amount,
                    credit: 0,
                },
                {
                    accountCode: '4000',
                    accountName: accounting_coa_1.ACCOUNT_BY_CODE['4000'].name,
                    debit: 0,
                    credit: amount,
                },
            ],
        });
    }
    /**
     * Settle AP for a received purchase (Dr AP / Cr cash). Idempotent per purchase.
     */
    async postPurchasePayment(organizationId, purchaseId, paymentMethod = 'cash') {
        const purchase = await this.prisma.inventoryPurchase.findFirst({
            where: { id: purchaseId, organizationId },
            include: {
                lines: { select: { quantity: true, unitCost: true } },
            },
        });
        if (!purchase)
            throw new common_1.NotFoundException('Payable not found');
        const amount = purchase.lines.reduce((s, l) => s + Number(l.unitCost) * l.quantity, 0);
        if (!(amount > 0))
            return;
        await this.ensureChartOfAccounts(organizationId);
        const cash = (0, accounting_coa_1.cashAccountForPaymentMethod)(paymentMethod);
        await this.postBalancedJournal(organizationId, {
            eventKey: `ap-pay:${purchase.id}`,
            sourceType: 'purchase_payment',
            sourceId: purchase.id,
            description: `Pay ${purchase.purchaseNumber}`,
            reference: purchase.purchaseNumber,
            entryDate: new Date(),
            category: 'purchase_payment',
            paymentMethod,
            lines: [
                {
                    accountCode: '2000',
                    accountName: accounting_coa_1.ACCOUNT_BY_CODE['2000'].name,
                    debit: amount,
                    credit: 0,
                },
                {
                    accountCode: cash.code,
                    accountName: cash.name,
                    debit: 0,
                    credit: amount,
                },
            ],
        });
    }
    async markPayablePaid(organizationId, purchaseId, paymentMethod = 'cash') {
        const purchase = await this.prisma.inventoryPurchase.findFirst({
            where: { id: purchaseId, organizationId },
            include: {
                supplier: { select: { name: true } },
                lines: { select: { quantity: true, unitCost: true } },
            },
        });
        if (!purchase)
            throw new common_1.NotFoundException('Payable not found');
        const amount = purchase.lines.reduce((s, l) => s + Number(l.unitCost) * l.quantity, 0);
        await this.postPurchasePayment(organizationId, purchaseId, paymentMethod);
        await this.prisma.inventoryPurchase.update({
            where: { id: purchase.id },
            data: { paymentStatus: 'paid' },
        });
        return {
            id: purchase.id,
            supplierName: purchase.supplier?.name ?? 'Supplier',
            reference: purchase.purchaseNumber,
            amount,
            dueDate: purchase.purchaseDate.toISOString(),
            status: 'paid',
            paidAmount: amount,
            category: 'purchase',
        };
    }
    async listCashBank(organizationId) {
        await this.ensureChartOfAccounts(organizationId);
        const { balances } = await this.accountBalances(organizationId);
        const cashAccounts = await this.prisma.accountingAccount.findMany({
            where: { organizationId, cashKind: { not: null }, isActive: true },
            orderBy: { code: 'asc' },
        });
        return {
            items: cashAccounts.map((a, i) => ({
                id: a.id,
                name: a.name,
                type: (a.cashKind ?? 'cash'),
                balance: balances.get(a.code) ?? 0,
                isDefault: i === 0,
            })),
        };
    }
    async getProfitLoss(organizationId, from, to) {
        await this.ensureChartOfAccounts(organizationId);
        const rangeFrom = from
            ? new Date(from)
            : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const rangeTo = to ? new Date(to) : new Date();
        const { balances } = await this.accountBalances(organizationId, {
            from: rangeFrom,
            to: rangeTo,
        });
        const incomeAccounts = await this.prisma.accountingAccount.findMany({
            where: { organizationId, type: 'income', isActive: true },
            orderBy: { code: 'asc' },
        });
        const expenseAccounts = await this.prisma.accountingAccount.findMany({
            where: { organizationId, type: 'expense', isActive: true },
            orderBy: { code: 'asc' },
        });
        const revenue = incomeAccounts
            .map((a) => ({ label: a.name, amount: balances.get(a.code) ?? 0 }))
            .filter((r) => r.amount !== 0);
        const expenses = expenseAccounts
            .map((a) => ({ label: a.name, amount: balances.get(a.code) ?? 0 }))
            .filter((r) => r.amount !== 0);
        const totalRevenue = revenue.reduce((s, r) => s + r.amount, 0);
        const totalExpenses = expenses.reduce((s, r) => s + r.amount, 0);
        const cogs = balances.get('5000') ?? 0;
        const gross = totalRevenue - cogs;
        return {
            periodLabel: `${rangeFrom.toISOString().slice(0, 10)} → ${rangeTo.toISOString().slice(0, 10)}`,
            revenue,
            expenses,
            totalRevenue,
            totalExpenses,
            netProfit: totalRevenue - totalExpenses,
            grossMargin: totalRevenue > 0 ? Math.round((gross / totalRevenue) * 1000) / 10 : 0,
        };
    }
    async getBalanceSheet(organizationId, asOf) {
        await this.ensureChartOfAccounts(organizationId);
        const asOfDate = asOf ? new Date(asOf) : new Date();
        const { balances, typeByCode } = await this.accountBalances(organizationId, {
            to: asOfDate,
        });
        const accounts = await this.prisma.accountingAccount.findMany({
            where: { organizationId, isActive: true },
            orderBy: { code: 'asc' },
        });
        const assets = accounts
            .filter((a) => a.type === 'asset')
            .map((a) => ({ label: a.name, amount: balances.get(a.code) ?? 0 }))
            .filter((r) => r.amount !== 0);
        const liabilities = accounts
            .filter((a) => a.type === 'liability')
            .map((a) => ({ label: a.name, amount: balances.get(a.code) ?? 0 }))
            .filter((r) => r.amount !== 0);
        const equityRows = accounts
            .filter((a) => a.type === 'equity')
            .map((a) => ({ label: a.name, amount: balances.get(a.code) ?? 0 }))
            .filter((r) => r.amount !== 0);
        // Retained earnings = income - expense (all time to asOf)
        const income = this.sumByType(balances, 'income', typeByCode);
        const expense = this.sumByType(balances, 'expense', typeByCode);
        const retained = income - expense;
        if (Math.abs(retained) > 0.001) {
            equityRows.push({ label: 'Retained earnings', amount: retained });
        }
        const totalAssets = assets.reduce((s, r) => s + r.amount, 0);
        const totalLiabilities = liabilities.reduce((s, r) => s + r.amount, 0);
        const totalEquity = equityRows.reduce((s, r) => s + r.amount, 0);
        return {
            asOfDate: asOfDate.toISOString(),
            assets,
            liabilities,
            equity: equityRows,
            totalAssets,
            totalLiabilities,
            totalEquity,
        };
    }
    // ─── internals ─────────────────────────────────────────────────────────────
    async postBalancedJournal(organizationId, input) {
        const existing = await this.prisma.accountingJournalEntry.findFirst({
            where: { organizationId, eventKey: input.eventKey },
            select: { id: true },
        });
        if (existing)
            return existing.id;
        const debitSum = input.lines.reduce((s, l) => s + l.debit, 0);
        const creditSum = input.lines.reduce((s, l) => s + l.credit, 0);
        if (Math.abs(debitSum - creditSum) > 0.01) {
            throw new common_1.BadRequestException('Journal is not balanced');
        }
        const created = await this.prisma.accountingJournalEntry.create({
            data: {
                organizationId,
                entryDate: input.entryDate,
                description: input.description,
                reference: input.reference,
                sourceType: input.sourceType,
                sourceId: input.sourceId,
                eventKey: input.eventKey,
                category: input.category,
                paymentMethod: input.paymentMethod,
                status: 'posted',
                lines: {
                    create: input.lines.map((l) => ({
                        accountCode: l.accountCode,
                        accountName: l.accountName,
                        debit: new client_1.Prisma.Decimal(Math.round(l.debit * 100) / 100),
                        credit: new client_1.Prisma.Decimal(Math.round(l.credit * 100) / 100),
                    })),
                },
            },
        });
        return created.id;
    }
    async accountBalances(organizationId, range) {
        const lines = await this.prisma.accountingJournalLine.findMany({
            where: {
                journalEntry: {
                    organizationId,
                    status: 'posted',
                    ...(range?.from || range?.to
                        ? {
                            entryDate: {
                                ...(range.from ? { gte: range.from } : {}),
                                ...(range.to ? { lte: range.to } : {}),
                            },
                        }
                        : {}),
                },
            },
            select: {
                accountCode: true,
                debit: true,
                credit: true,
            },
        });
        const accounts = await this.prisma.accountingAccount.findMany({
            where: { organizationId },
            select: { code: true, type: true },
        });
        const typeByCode = new Map(accounts.map((a) => [a.code, a.type]));
        for (const [code, meta] of Object.entries(accounting_coa_1.ACCOUNT_BY_CODE)) {
            if (!typeByCode.has(code))
                typeByCode.set(code, meta.type);
        }
        const balances = new Map();
        for (const line of lines) {
            const debit = Number(line.debit);
            const credit = Number(line.credit);
            const type = typeByCode.get(line.accountCode);
            // Assets/expenses: debit increases; Liabilities/equity/income: credit increases
            const signed = type === 'asset' || type === 'expense'
                ? debit - credit
                : credit - debit;
            balances.set(line.accountCode, (balances.get(line.accountCode) ?? 0) + signed);
        }
        return { balances, typeByCode };
    }
    sumByType(balances, type, typeByCode) {
        let sum = 0;
        for (const [code, amount] of balances) {
            if (typeByCode.get(code) === type)
                sum += amount;
        }
        return sum;
    }
    journalAmount(lines) {
        return lines.reduce((max, l) => Math.max(max, Number(l.debit), Number(l.credit)), 0);
    }
    journalToLedgerEntry(row) {
        const amount = this.journalAmount(row.lines);
        const type = this.inferType(row);
        const cashLine = row.lines.find((l) => ['1000', '1010', '1020', '1030', '1100'].includes(l.accountCode));
        return {
            id: row.id,
            date: row.entryDate.toISOString(),
            type,
            category: row.category ?? row.sourceType,
            description: row.description,
            amount,
            paymentMethod: row.paymentMethod || 'cash',
            accountName: cashLine?.accountName ?? row.lines[0]?.accountName ?? 'General',
            reference: row.reference ?? undefined,
            relatedOrderId: row.sourceType.includes('order') ||
                row.sourceType === 'order_collection'
                ? row.sourceId
                : undefined,
            relatedSupplier: row.sourceType.includes('purchase')
                ? (row.reference ?? undefined)
                : undefined,
            createdAt: row.postedAt.toISOString(),
        };
    }
    /** Rows inferType could classify as one of `types`; undefined = no narrowing. */
    typeSupersetWhere(types) {
        const codesOf = (kind) => accounting_coa_1.STANDARD_COA.filter((a) => a.type === kind).map((a) => a.code);
        const branches = [];
        for (const type of types) {
            if (type === 'income') {
                branches.push({
                    sourceType: {
                        in: ['manual_income', 'order_collection', 'order_sales'],
                    },
                }, { category: 'order_sales' }, {
                    lines: {
                        some: {
                            accountCode: { in: codesOf('income') },
                            credit: { gt: 0 },
                        },
                    },
                });
            }
            else if (type === 'expense') {
                branches.push({ sourceType: { in: ['manual_expense', 'purchase_payment'] } }, {
                    lines: {
                        some: {
                            accountCode: { in: codesOf('expense') },
                            debit: { gt: 0 },
                        },
                    },
                });
            }
            else {
                return undefined;
            }
        }
        return { OR: branches };
    }
    inferType(row) {
        if (row.sourceType === 'manual_income' || row.category === 'order_sales') {
            return 'income';
        }
        if (row.sourceType === 'manual_expense' ||
            row.sourceType === 'purchase_payment') {
            return 'expense';
        }
        if (row.sourceType === 'order_collection' ||
            row.sourceType === 'order_sales') {
            return 'income';
        }
        // Inventory journals
        if (row.sourceType === 'inventory' ||
            row.eventKey.startsWith('sale-cogs') ||
            row.eventKey.includes('purchase')) {
            return 'journal';
        }
        const hasExpense = row.lines.some((l) => {
            const t = accounting_coa_1.ACCOUNT_BY_CODE[l.accountCode]?.type;
            return t === 'expense' && Number(l.debit) > 0;
        });
        if (hasExpense)
            return 'expense';
        const hasIncome = row.lines.some((l) => {
            const t = accounting_coa_1.ACCOUNT_BY_CODE[l.accountCode]?.type;
            return t === 'income' && Number(l.credit) > 0;
        });
        if (hasIncome)
            return 'income';
        return 'journal';
    }
    /** "This month" chip applies only when no explicit date range was picked. */
    withMonthFilter(query) {
        if (query.filter !== 'this_month' || query.dateFrom || query.dateTo)
            return query;
        const timeZone = (0, zoned_date_range_1.resolveBusinessTimeZone)(query.tz);
        const today = (0, zoned_date_range_1.zonedYmd)(new Date(), timeZone);
        const first = `${today.y}-${String(today.m).padStart(2, '0')}-01`;
        return { ...query, dateFrom: first };
    }
};
exports.AccountingService = AccountingService;
exports.AccountingService = AccountingService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AccountingService);
