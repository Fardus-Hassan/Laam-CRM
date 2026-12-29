import type { PayItemImportResult } from '@laam/types';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import { PayrollService } from './payroll.service';
/** Blank = no amount. Returns null for anything that is not a non-negative number. */
export declare function parseAmount(value: ExcelJS.CellValue): number | null;
export declare class PayrollPayItemImportService {
    private readonly prisma;
    private readonly payroll;
    constructor(prisma: PrismaService, payroll: PayrollService);
    private manualTypes;
    private salariedEmployees;
    /** This month's amounts as an editable sheet: one column per "enter each month" item. */
    template(organizationId: string, yearMonth: string): Promise<Buffer>;
    import(organizationId: string, userId: string, yearMonth: string, file: Buffer, dryRun: boolean): Promise<PayItemImportResult>;
}
//# sourceMappingURL=payroll-pay-item-import.service.d.ts.map