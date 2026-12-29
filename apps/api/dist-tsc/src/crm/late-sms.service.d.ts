import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceService } from './attendance.service';
import { PayrollService } from './payroll.service';
import { SmsService } from './sms.service';
/**
 * Texts an employee once on a day that counts as late.
 * The taka figure is the payroll late rule for this month, not a separate cut.
 */
export declare class LateSmsService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly sms;
    private readonly payroll;
    private readonly attendance;
    private readonly logger;
    private timer;
    private running;
    constructor(prisma: PrismaService, sms: SmsService, payroll: PayrollService, attendance: AttendanceService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    noteEmployees(organizationId: string, events: Array<{
        employeeId: string;
        workDate: string;
    }>): void;
    tick(now?: Date): Promise<void>;
    private runOrg;
    consider(organizationId: string, employeeId: string, now?: Date, requestedWorkDate?: string): Promise<void>;
    /** Today, or yesterday if the server was down when the punch landed. Older days stay silent. */
    private resolveWorkDate;
    private claim;
}
//# sourceMappingURL=late-sms.service.d.ts.map