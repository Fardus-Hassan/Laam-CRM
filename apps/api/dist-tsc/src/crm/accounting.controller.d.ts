import type { AccountType, PaymentMethod } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { AccountingService } from './accounting.service';
declare class CreateIncomeDto {
    date: string;
    category: string;
    description: string;
    amount: number;
    paymentMethod: PaymentMethod;
    accountName?: string;
    reference?: string;
    relatedOrderId?: string;
}
declare class CreateExpenseDto {
    date: string;
    category: string;
    description: string;
    amount: number;
    paymentMethod: PaymentMethod;
    accountName?: string;
    reference?: string;
    relatedSupplier?: string;
}
declare class CreateAccountDto {
    code: string;
    name: string;
    type: AccountType;
}
declare class SetActiveDto {
    isActive: boolean;
}
export declare class AccountingController {
    private readonly accounting;
    constructor(accounting: AccountingService);
    overview(user: AuthUserPayload): Promise<{
        totalIncome: number;
        totalExpense: number;
        netProfit: number;
        cashBalance: number;
        receivablesTotal: number;
        payablesTotal: number;
        incomeThisMonth: number;
        expenseThisMonth: number;
        recentTransactions: {
            id: string;
            date: string;
            type: "income" | "expense" | "transfer" | "journal";
            category: string;
            description: string;
            amount: number;
            paymentMethod: "cash" | "bkash" | "nagad" | "bank" | "card" | "cod";
            accountName: string;
            createdAt: string;
            reference?: string | undefined;
            relatedOrderId?: string | undefined;
            relatedSupplier?: string | undefined;
            createdByName?: string | undefined;
        }[];
    }>;
    listIncome(user: AuthUserPayload, filter?: string, search?: string, page?: string, pageSize?: string, dateFrom?: string, dateTo?: string, tz?: string): Promise<{
        items: {
            id: string;
            date: string;
            type: "income" | "expense" | "transfer" | "journal";
            category: string;
            description: string;
            amount: number;
            paymentMethod: "cash" | "bkash" | "nagad" | "bank" | "card" | "cod";
            accountName: string;
            createdAt: string;
            reference?: string | undefined;
            relatedOrderId?: string | undefined;
            relatedSupplier?: string | undefined;
            createdByName?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            totalAmount: number;
            count: number;
        };
        filters?: {
            id: string;
            label: string;
            count: number;
        }[] | undefined;
    }>;
    createIncome(user: AuthUserPayload, body: CreateIncomeDto): Promise<{
        id: string;
        date: string;
        description: string;
        amount: number;
        paymentMethod: "cash" | "bkash" | "nagad" | "bank" | "card" | "cod";
        accountName: string;
        createdAt: string;
        type: "income";
        category: string;
        reference?: string | undefined;
        relatedOrderId?: string | undefined;
        relatedSupplier?: string | undefined;
        createdByName?: string | undefined;
    }>;
    listExpenses(user: AuthUserPayload, filter?: string, search?: string, page?: string, pageSize?: string, dateFrom?: string, dateTo?: string, tz?: string): Promise<{
        items: {
            id: string;
            date: string;
            type: "income" | "expense" | "transfer" | "journal";
            category: string;
            description: string;
            amount: number;
            paymentMethod: "cash" | "bkash" | "nagad" | "bank" | "card" | "cod";
            accountName: string;
            createdAt: string;
            reference?: string | undefined;
            relatedOrderId?: string | undefined;
            relatedSupplier?: string | undefined;
            createdByName?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            totalAmount: number;
            count: number;
        };
        filters?: {
            id: string;
            label: string;
            count: number;
        }[] | undefined;
    }>;
    createExpense(user: AuthUserPayload, body: CreateExpenseDto): Promise<{
        id: string;
        date: string;
        description: string;
        amount: number;
        paymentMethod: "cash" | "bkash" | "nagad" | "bank" | "card" | "cod";
        accountName: string;
        createdAt: string;
        type: "expense";
        category: string;
        reference?: string | undefined;
        relatedOrderId?: string | undefined;
        relatedSupplier?: string | undefined;
        createdByName?: string | undefined;
    }>;
    listLedger(user: AuthUserPayload, search?: string, page?: string, pageSize?: string, dateFrom?: string, dateTo?: string, tz?: string): Promise<{
        items: {
            id: string;
            date: string;
            type: "income" | "expense" | "transfer" | "journal";
            category: string;
            description: string;
            amount: number;
            paymentMethod: "cash" | "bkash" | "nagad" | "bank" | "card" | "cod";
            accountName: string;
            createdAt: string;
            reference?: string | undefined;
            relatedOrderId?: string | undefined;
            relatedSupplier?: string | undefined;
            createdByName?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            totalAmount: number;
            count: number;
        };
        filters?: {
            id: string;
            label: string;
            count: number;
        }[] | undefined;
    }>;
    receivables(user: AuthUserPayload): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).ReceivableItem[];
        total: number;
    }>;
    collectReceivable(user: AuthUserPayload, id: string): Promise<{
        id: string;
        customerName: string;
        orderNumber: string;
        amount: number;
        dueDate: string;
        status: "pending" | "partial" | "collected" | "overdue";
        collectedAmount: number;
        customerPhone?: string | undefined;
        note?: string | undefined;
    }>;
    payables(user: AuthUserPayload): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).PayableItem[];
        total: number;
    }>;
    payPayable(user: AuthUserPayload, id: string): Promise<{
        id: string;
        supplierName: string;
        reference: string;
        amount: number;
        dueDate: string;
        status: "pending" | "partial" | "overdue" | "paid";
        paidAmount: number;
        category?: string | undefined;
    }>;
    cashBank(user: AuthUserPayload): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).CashBankAccount[];
    }>;
    chart(user: AuthUserPayload): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).ChartOfAccount[];
    }>;
    createAccount(user: AuthUserPayload, body: CreateAccountDto): Promise<{
        id: string;
        code: string;
        name: string;
        type: "asset" | "liability" | "equity" | "income" | "expense";
        balance: number;
        isActive: boolean;
    }>;
    patchAccount(user: AuthUserPayload, id: string, body: SetActiveDto): Promise<{
        id: string;
        code: string;
        name: string;
        type: "asset" | "liability" | "equity" | "income" | "expense";
        balance: number;
        isActive: boolean;
    }>;
    profitLoss(user: AuthUserPayload, from?: string, to?: string): Promise<{
        periodLabel: string;
        revenue: {
            label: string;
            amount: number;
        }[];
        expenses: {
            label: string;
            amount: number;
        }[];
        totalRevenue: number;
        totalExpenses: number;
        netProfit: number;
        grossMargin: number;
    }>;
    balanceSheet(user: AuthUserPayload, asOf?: string): Promise<{
        asOfDate: string;
        assets: {
            label: string;
            amount: number;
        }[];
        liabilities: {
            label: string;
            amount: number;
        }[];
        equity: {
            label: string;
            amount: number;
        }[];
        totalAssets: number;
        totalLiabilities: number;
        totalEquity: number;
    }>;
}
export {};
//# sourceMappingURL=accounting.controller.d.ts.map