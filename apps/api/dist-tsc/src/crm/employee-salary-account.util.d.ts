import { type SalaryPaymentMethod } from '@laam/types';
export type SalaryAccountRow = {
    paymentMethod: string | null;
    bankName: string | null;
    bankBranch: string | null;
    bankRoutingNumber: string | null;
    bankAccount: string | null;
};
type SalaryAccountPayload = {
    paymentMethod?: SalaryPaymentMethod | null;
    bankName?: string | null;
    bankBranch?: string | null;
    bankRoutingNumber?: string | null;
    bankAccount?: string | null;
};
/**
 * Salary-account fields that actually change. A masked value sent back by a form
 * ("•••• 7890") means "unchanged". Changing anything needs payroll access.
 */
export declare function salaryAccountChanges(payload: SalaryAccountPayload, current: SalaryAccountRow | null, canEdit: boolean): Partial<SalaryAccountRow>;
/** Audit text for a salary-account change. Account numbers stay masked. */
export declare function describeSalaryAccountChange(before: SalaryAccountRow | null, changes: Partial<SalaryAccountRow>): string;
/** One line for sheets: "DBBL, Gulshan · 1234567" or "bKash · 01712…". */
export declare function formatSalaryAccount(row: SalaryAccountRow): string;
export {};
//# sourceMappingURL=employee-salary-account.util.d.ts.map