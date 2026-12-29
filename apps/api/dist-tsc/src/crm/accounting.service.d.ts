import type { AccountingOverview, AccountType, BalanceSheetReport, CashBankAccount, ChartOfAccount, CreateExpensePayload, CreateIncomePayload, ExpenseListItem, IncomeListItem, PayableItem, PaymentMethod, ProfitLossReport, ReceivableItem, TransactionListQuery, TransactionListResponse, TransactionType } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class AccountingService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    ensureChartOfAccounts(organizationId: string): Promise<void>;
    listChartOfAccounts(organizationId: string): Promise<{
        items: ChartOfAccount[];
    }>;
    createAccount(organizationId: string, input: {
        code: string;
        name: string;
        type: AccountType;
    }): Promise<ChartOfAccount>;
    setAccountActive(organizationId: string, id: string, isActive: boolean): Promise<ChartOfAccount>;
    getOverview(organizationId: string): Promise<AccountingOverview>;
    listLedger(organizationId: string, query: TransactionListQuery, options?: {
        types?: TransactionType[];
        categories?: string[];
    }): Promise<TransactionListResponse>;
    listIncome(organizationId: string, query: TransactionListQuery): Promise<TransactionListResponse>;
    listExpenses(organizationId: string, query: TransactionListQuery): Promise<TransactionListResponse>;
    createIncome(organizationId: string, input: CreateIncomePayload, actorName?: string): Promise<IncomeListItem>;
    createExpense(organizationId: string, input: CreateExpensePayload, actorName?: string): Promise<ExpenseListItem>;
    /** Open COD/partial balances (sidebar badge). */
    openReceivablesCount(organizationId: string): Promise<number>;
    listReceivables(organizationId: string): Promise<{
        items: ReceivableItem[];
        total: number;
    }>;
    listPayables(organizationId: string): Promise<{
        items: PayableItem[];
        total: number;
    }>;
    markReceivableCollected(organizationId: string, orderId: string, paymentMethod?: PaymentMethod): Promise<ReceivableItem>;
    /**
     * Post sales collection to GL (Dr cash/method, Cr Sales).
     * Idempotent on cumulative paid-to amount so ops payments and AR collect share keys.
     * COD as a method is treated as cash-in-hand (not AR) once money is collected.
     */
    postOrderCollection(organizationId: string, input: {
        orderId: string;
        orderNumber: string;
        amount: number;
        paidTo: number;
        paymentMethod: string;
    }): Promise<string | null>;
    /**
     * Settle AP for a received purchase (Dr AP / Cr cash). Idempotent per purchase.
     */
    postPurchasePayment(organizationId: string, purchaseId: string, paymentMethod?: PaymentMethod): Promise<void>;
    markPayablePaid(organizationId: string, purchaseId: string, paymentMethod?: PaymentMethod): Promise<PayableItem>;
    listCashBank(organizationId: string): Promise<{
        items: CashBankAccount[];
    }>;
    getProfitLoss(organizationId: string, from?: string, to?: string): Promise<ProfitLossReport>;
    getBalanceSheet(organizationId: string, asOf?: string): Promise<BalanceSheetReport>;
    private postBalancedJournal;
    private accountBalances;
    private sumByType;
    private journalAmount;
    private journalToLedgerEntry;
    /** Rows inferType could classify as one of `types`; undefined = no narrowing. */
    private typeSupersetWhere;
    private inferType;
    /** "This month" chip applies only when no explicit date range was picked. */
    private withMonthFilter;
}
//# sourceMappingURL=accounting.service.d.ts.map