import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import {
  ATTENDANCE_TIMEZONE,
  addDaysYmd,
  formatDateInTimeZone,
} from './attendance-daily.util';
import { AttendanceService } from './attendance.service';
import { buildLateSms, latePolicyLine } from './late-sms.util';
import { PayrollService } from './payroll.service';
import { normalizeBdLocalMobile, SmsService } from './sms.service';
import { dhakaDayStartUtc } from './sms-followup.util';

const TICK_MS = 15 * 60_000;
const SEND_CAP = 40;
const STALE_CLAIM_MS = 15 * 60_000;
const NOT_LATE = 'Day is not late';

type LateSmsRow = {
  id: string;
  status: string;
  updatedAt: Date;
  error: string | null;
};

/**
 * Texts an employee once on a day that counts as late.
 * The taka figure is the payroll late rule for this month, not a separate cut.
 */
@Injectable()
export class LateSmsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LateSmsService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsService,
    private readonly payroll: PayrollService,
    private readonly attendance: AttendanceService,
  ) {}

  onModuleInit() {
    if (process.env['NODE_ENV'] === 'test') return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    setTimeout(() => void this.tick(), 90_000).unref?.();
    this.logger.log('Late SMS check every 15 min');
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  noteEmployees(
    organizationId: string,
    events: Array<{ employeeId: string; workDate: string }>,
  ): void {
    const seen = new Set<string>();
    for (const event of events) {
      if (!event.employeeId || !event.workDate) continue;
      const key = `${event.employeeId}:${event.workDate}`;
      if (seen.has(key)) continue;
      seen.add(key);
      void this.consider(
        organizationId,
        event.employeeId,
        new Date(),
        event.workDate,
      ).catch((error) => {
        this.logger.warn(
          `Late SMS ${event.employeeId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    }
  }

  async tick(now = new Date()): Promise<void> {
    if (this.running) return;
    if (!(await databaseIsWritable(this.prisma))) return;
    this.running = true;
    try {
      const configs = await this.prisma.payrollOrgSettings.findMany({
        where: {
          lateSmsEnabled: true,
          organization: { status: { not: 'suspended' } },
        },
        select: { organizationId: true },
      });
      const today = formatDateInTimeZone(now, ATTENDANCE_TIMEZONE);
      const windowStart = new Date(dhakaDayStartUtc(today).getTime() - 24 * 60 * 60_000);
      for (const config of configs) {
        try {
          await this.runOrg(config.organizationId, today, windowStart, now);
        } catch (error) {
          this.logger.error(
            `Late SMS org ${config.organizationId}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async runOrg(
    organizationId: string,
    today: string,
    windowStart: Date,
    now: Date,
  ) {
    const gateway = await this.prisma.smsIntegration.findUnique({
      where: { organizationId },
      select: { enabled: true, credentialsEnc: true },
    });
    if (!gateway?.enabled || !gateway.credentialsEnc) return;

    const yesterday = addDaysYmd(today, -1);
    const [punches, done] = await Promise.all([
      this.prisma.attendancePunch.findMany({
        where: {
          organizationId,
          deletedAt: null,
          employeeId: { not: null },
          punchedAt: { gte: windowStart, lte: now },
        },
        select: { employeeId: true, punchedAt: true },
        orderBy: { punchedAt: 'desc' },
        take: 500,
      }),
      this.prisma.attendanceLateSms.findMany({
        where: {
          organizationId,
          workDate: { in: [today, yesterday] },
          status: { in: ['sent', 'skipped'] },
        },
        select: { employeeId: true, workDate: true, error: true },
      }),
    ]);
    const finished = new Set(
      done
        .filter((row) => row.error !== NOT_LATE)
        .map((row) => `${row.employeeId}:${row.workDate}`),
    );
    const pending: Array<{ employeeId: string; workDate: string }> = [];
    const seen = new Set<string>();
    for (const punch of punches) {
      if (!punch.employeeId) continue;
      const workDate = formatDateInTimeZone(punch.punchedAt, ATTENDANCE_TIMEZONE);
      if (workDate !== today && workDate !== yesterday) continue;
      const key = `${punch.employeeId}:${workDate}`;
      if (finished.has(key) || seen.has(key)) continue;
      seen.add(key);
      pending.push({ employeeId: punch.employeeId, workDate });
      if (pending.length >= SEND_CAP) break;
    }
    for (const item of pending) {
      await this.consider(organizationId, item.employeeId, now, item.workDate);
    }
  }

  async consider(
    organizationId: string,
    employeeId: string,
    now = new Date(),
    requestedWorkDate?: string,
  ): Promise<void> {
    const settings = await this.payroll.getSettings(organizationId);
    if (!settings.lateSmsEnabled) return;

    const workDate = this.resolveWorkDate(now, requestedWorkDate);
    if (!workDate) return;

    const period = await this.payroll
      .periodForDate(organizationId, workDate)
      .catch(() => null);
    // The day already sits inside an approved run, so no new cut can apply.
    if (!period || workDate < period.from) return;
    const { from, yearMonth } = period;
    const existing = await this.prisma.attendanceLateSms.findUnique({
      where: {
        attendance_late_sms_once: {
          organizationId,
          employeeId,
          workDate,
        },
      },
    });
    if (existing?.status === 'sent') return;
    if (existing?.status === 'skipped' && existing.error !== NOT_LATE) return;
    const freshClaim =
      existing?.status === 'sending' &&
      now.getTime() - existing.updatedAt.getTime() < STALE_CLAIM_MS;
    if (freshClaim) return;

    const raw = await this.attendance.listDaily(organizationId, {
      from,
      to: workDate,
      employeeId,
    });
    const rows = Array.isArray(raw) ? raw : raw.items;
    const dayRow = rows.find((row) => row.date === workDate);
    if (!dayRow?.isLate || dayRow.lateConsidered) {
      if (existing && existing.status !== 'skipped') {
        await this.prisma.attendanceLateSms.update({
          where: { id: existing.id },
          data: { status: 'skipped', error: NOT_LATE },
        });
      }
      return;
    }

    const gateway = await this.prisma.smsIntegration.findUnique({
      where: { organizationId },
      select: { enabled: true, credentialsEnc: true },
    });
    if (!gateway?.enabled || !gateway.credentialsEnc) return;

    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { id: employeeId, organizationId, isActive: true },
      select: { name: true, phone: true, employeeCode: true },
    });
    const localMobile = employee?.phone
      ? normalizeBdLocalMobile(employee.phone)
      : null;
    // No row yet, so a phone added later the same day can still be texted.
    if (!employee || !localMobile) return;

    const lateCount = rows.filter(
      (row) => row.isLate && !row.lateConsidered,
    ).length;
    const cut = await this.payroll.lateSalaryCut(
      organizationId,
      employeeId,
      yearMonth,
      lateCount,
    );
    const policyLine = latePolicyLine({
      lateEveryDays: settings.lateEveryDays,
      lateDeductDays: settings.lateDeductDays,
      deductionBase: settings.deductionBase,
      flatPerLateBdt: cut.flatPerLateBdt,
    });
    const cutApplies =
      cut.flatPerLateBdt > 0 ||
      (settings.lateEveryDays > 0 &&
        settings.lateDeductDays > 0 &&
        lateCount >= settings.lateEveryDays);
    const message = buildLateSms({
      template: settings.lateSmsMessage,
      employeeName: employee.name,
      employeeId: employee.employeeCode?.trim() ?? '',
      date: workDate,
      lateMinutes: dayRow.lateMinutes,
      lateCount,
      policyLine,
      deductedBdt: cut.totalBdt,
      thisLateBdt: cut.thisLateBdt,
      hasSalary: cut.hasSalary,
      cutApplies,
    });

    const claimId = await this.claim(
      organizationId,
      employeeId,
      workDate,
      lateCount,
      cut.totalBdt,
      existing,
      now,
    );
    if (!claimId) return;

    const already = await this.prisma.smsLog.findFirst({
      where: {
        organizationId,
        toPhone: `88${localMobile}`,
        status: 'sent',
        message,
        createdAt: { gte: new Date(now.getTime() - 48 * 60 * 60_000) },
      },
      select: { id: true },
    });
    if (already) {
      await this.prisma.attendanceLateSms.update({
        where: { id: claimId },
        data: { status: 'sent', error: null, sentAt: new Date() },
      });
      return;
    }

    try {
      await this.sms.sendPlain(organizationId, employee.phone!, message, {
        name: 'Late SMS',
      });
      await this.prisma.attendanceLateSms.update({
        where: { id: claimId },
        data: { status: 'sent', error: null, sentAt: new Date() },
      });
    } catch (error) {
      const text = (error instanceof Error ? error.message : String(error)).slice(0, 500);
      const skipped =
        error instanceof BadRequestException && /invalid mobile/i.test(text);
      await this.prisma.attendanceLateSms.update({
        where: { id: claimId },
        data: { status: skipped ? 'skipped' : 'failed', error: text },
      });
      if (!skipped) this.logger.warn(`Late SMS ${employeeId}: ${text}`);
    }
  }

  /** Today, or yesterday if the server was down when the punch landed. Older days stay silent. */
  private resolveWorkDate(now: Date, requested?: string): string | null {
    const today = formatDateInTimeZone(now, ATTENDANCE_TIMEZONE);
    const workDate = requested ?? today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) return null;
    if (workDate !== today && workDate !== addDaysYmd(today, -1)) return null;
    return workDate;
  }

  private async claim(
    organizationId: string,
    employeeId: string,
    workDate: string,
    lateCount: number,
    deductedBdt: number,
    existing: LateSmsRow | null,
    now: Date,
  ): Promise<string | null> {
    if (!existing) {
      try {
        const created = await this.prisma.attendanceLateSms.create({
          data: {
            organizationId,
            employeeId,
            workDate,
            lateCount,
            deductedBdt,
            status: 'sending',
          },
        });
        return created.id;
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          (error as { code?: string }).code === 'P2002'
        ) {
          return null;
        }
        throw error;
      }
    }
    const stale =
      existing.status === 'sending' &&
      now.getTime() - existing.updatedAt.getTime() >= STALE_CLAIM_MS;
    const reversible = existing.status === 'skipped' && existing.error === NOT_LATE;
    if (existing.status !== 'failed' && !stale && !reversible) return null;
    const taken = await this.prisma.attendanceLateSms.updateMany({
      where: { id: existing.id, status: existing.status },
      data: { status: 'sending', error: null, lateCount, deductedBdt },
    });
    return taken.count ? existing.id : null;
  }
}
