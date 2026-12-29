import type { AddLoanCashRepaymentPayload, CreateEmployeeLoanPayload, EmployeeLoan, EmployeeLoanKind, UpdateEmployeeLoanPayload } from '@laam/types';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PayrollActivityService } from './payroll-activity.service';
export type LoanInstalment = {
    loanId: string;
    kind: EmployeeLoanKind;
    amountBdt: number;
};
export declare class PayrollLoanService {
    private readonly prisma;
    private readonly activity;
    constructor(prisma: PrismaService, activity: PayrollActivityService);
    private map;
    private readonly include;
    private load;
    list(organizationId: string, filters?: {
        status?: string;
        employeeId?: string;
    }): Promise<EmployeeLoan[]>;
    create(organizationId: string, actorUserId: string, payload: CreateEmployeeLoanPayload): Promise<EmployeeLoan>;
    update(organizationId: string, id: string, actorUserId: string, payload: UpdateEmployeeLoanPayload): Promise<EmployeeLoan>;
    addCashRepayment(organizationId: string, id: string, actorUserId: string, payload: AddLoanCashRepaymentPayload): Promise<EmployeeLoan>;
    /**
     * What each active loan takes from this month's pay: the instalment, or what is
     * left if less. Payroll repayments for this same month are ignored so a draft can
     * be regenerated without counting itself.
     */
    instalmentsForMonth(organizationId: string, yearMonth: string): Promise<Map<string, LoanInstalment[]>>;
    /** On approve: book each instalment on the payslips as a repayment, closing paid-off loans. */
    recordPayrollRepayments(tx: Prisma.TransactionClient, organizationId: string, period: {
        id: string;
        yearMonth: string;
    }, items: Array<{
        loanId: string;
        amountBdt: number;
    }>): Promise<void>;
}
//# sourceMappingURL=payroll-loan.service.d.ts.map