import type { PayrollPeriod } from '@laam/types';
export type BankAdviceRow = {
    employeeCode: string;
    employeeName: string;
    netBdt: number;
    paymentMethod: string | null;
    bankName: string | null;
    bankBranch: string | null;
    bankRoutingNumber: string | null;
    bankAccount: string | null;
};
/** What a payments officer must fix before sending; empty when the row is ready. */
export declare function bankAdviceProblem(row: BankAdviceRow): string;
export declare function buildBankAdviceXlsx(input: {
    organizationName: string;
    period: PayrollPeriod;
    rows: BankAdviceRow[];
}): Promise<Buffer>;
//# sourceMappingURL=payroll-bank-file.util.d.ts.map