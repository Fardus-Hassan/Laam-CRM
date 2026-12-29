/**
 * Standard BD SME chart of accounts used by inventory + accounting.
 * Keep codes stable — inventory journals hard-reference these.
 */
export declare const STANDARD_COA: readonly [{
    readonly code: "1000";
    readonly name: "Cash on Hand";
    readonly type: "asset";
    readonly cashKind: "cash";
}, {
    readonly code: "1010";
    readonly name: "bKash";
    readonly type: "asset";
    readonly cashKind: "bkash";
}, {
    readonly code: "1020";
    readonly name: "Nagad";
    readonly type: "asset";
    readonly cashKind: "nagad";
}, {
    readonly code: "1030";
    readonly name: "Bank Account";
    readonly type: "asset";
    readonly cashKind: "bank";
}, {
    readonly code: "1100";
    readonly name: "Accounts Receivable";
    readonly type: "asset";
    readonly cashKind: null;
}, {
    readonly code: "1200";
    readonly name: "Inventory Stock";
    readonly type: "asset";
    readonly cashKind: null;
}, {
    readonly code: "2000";
    readonly name: "Accounts Payable";
    readonly type: "liability";
    readonly cashKind: null;
}, {
    readonly code: "3000";
    readonly name: "Owner Equity";
    readonly type: "equity";
    readonly cashKind: null;
}, {
    readonly code: "4000";
    readonly name: "Sales Revenue";
    readonly type: "income";
    readonly cashKind: null;
}, {
    readonly code: "4100";
    readonly name: "Other Income";
    readonly type: "income";
    readonly cashKind: null;
}, {
    readonly code: "5000";
    readonly name: "Cost of Goods Sold";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5100";
    readonly name: "Courier Expense";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5200";
    readonly name: "Packaging Expense";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5210";
    readonly name: "Facebook Ads";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5220";
    readonly name: "Salary";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5230";
    readonly name: "Rent";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5240";
    readonly name: "Utilities";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5299";
    readonly name: "Other Expense";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5300";
    readonly name: "Inventory Write-off";
    readonly type: "expense";
    readonly cashKind: null;
}, {
    readonly code: "5400";
    readonly name: "Inventory Reconciliation Adj";
    readonly type: "expense";
    readonly cashKind: null;
}];
export type StandardAccountCode = (typeof STANDARD_COA)[number]['code'];
export declare const ACCOUNT_BY_CODE: Record<string, (typeof STANDARD_COA)[number]>;
export declare function cashAccountForPaymentMethod(method: string): {
    code: string;
    name: string;
};
export declare function incomeCreditAccount(category: string): {
    code: string;
    name: string;
};
export declare function expenseDebitAccount(category: string): {
    code: string;
    name: string;
};
//# sourceMappingURL=accounting-coa.d.ts.map