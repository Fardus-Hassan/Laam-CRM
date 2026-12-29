import type { PayrollLine, PayrollPeriod, SalarySheetSignature } from '@laam/types';
export type SalarySheetEmployee = {
    designation: string | null;
    joiningDate: string | null;
    bankAccount: string | null;
};
export type SalarySheetColumnType = {
    id: string;
    name: string;
    isActive: boolean;
};
export type SalarySheetInput = {
    organizationName: string;
    period: PayrollPeriod;
    lines: PayrollLine[];
    employees: Map<string, SalarySheetEmployee>;
    allowanceTypes: SalarySheetColumnType[];
    earningItemTypes: SalarySheetColumnType[];
    deductionItemTypes: SalarySheetColumnType[];
    signatures: SalarySheetSignature[];
};
/** "0Y 9M 14D" from joining date to the end of the pay period. */
export declare function jobDuration(joiningDate: string | null, asOf: string): string;
export declare function buildSalarySheetXlsx(input: SalarySheetInput): Promise<Buffer>;
//# sourceMappingURL=payroll-salary-sheet.util.d.ts.map