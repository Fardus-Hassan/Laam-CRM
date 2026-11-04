import { BadRequestException } from '@nestjs/common';
import { payrollPeriodBounds, payrollYearMonthForDate } from '@laam/types';

import { LateSmsService } from './late-sms.service';

const todayRow = {
  date: '2026-10-24',
  employeeId: 'emp-1',
  isLate: true,
  lateMinutes: 25,
};

function harness(overrides?: {
  rows?: unknown[];
  settings?: Record<string, unknown>;
  existing?: unknown;
  phone?: string | null;
  alreadySent?: { id: string } | null;
}) {
  const sendPlain = jest.fn(async () => undefined);
  const prisma = {
    payrollOrgSettings: { findMany: jest.fn(async () => []) },
    smsIntegration: {
      findUnique: jest.fn(async () => ({ enabled: true, credentialsEnc: 'enc' })),
    },
    attendancePunch: { findMany: jest.fn(async () => []) },
    attendanceLateSms: {
      findMany: jest.fn(async () => []),
      findUnique: jest.fn(async () => overrides?.existing ?? null),
      create: jest.fn(async () => ({ id: 'sms-1' })),
      update: jest.fn(async () => ({})),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    smsLog: {
      findFirst: jest.fn(async () => overrides?.alreadySent ?? null),
    },
    attendanceEmployee: {
      findFirst: jest.fn(async () => ({
        name: 'Rina',
        phone: overrides?.phone === undefined ? '01711111111' : overrides.phone,
      })),
    },
  };
  const settings = {
    lateSmsEnabled: true,
    lateSmsMessage: 'Hi {employee_name}. Late {late_count}. Cut Tk {deducted_amount}. {policy_line}',
    lateEveryDays: 3,
    lateDeductDays: 1,
    deductionBase: 'basic',
    payCycleStartDay: 1,
    ...overrides?.settings,
  };
  const payroll = {
    getSettings: jest.fn(async () => settings),
    periodForDate: jest.fn(async (_org: string, workDate: string) => {
      const yearMonth = payrollYearMonthForDate(
        workDate,
        settings.payCycleStartDay as number,
      );
      const bounds = payrollPeriodBounds(
        yearMonth,
        settings.payCycleStartDay as number,
      );
      return { yearMonth, from: bounds.from, to: bounds.to };
    }),
    lateSalaryCut: jest.fn(async () => ({
      totalBdt: 1000,
      thisLateBdt: 1000,
      flatPerLateBdt: 0,
      hasSalary: true,
    })),
  };
  const attendance = {
    listDaily: jest.fn(async () => overrides?.rows ?? [todayRow]),
  };
  const service = new LateSmsService(
    prisma as never,
    { sendPlain } as never,
    payroll as never,
    attendance as never,
  );
  return { service, prisma, sendPlain, payroll, attendance };
}

describe('LateSmsService', () => {
  const now = new Date('2026-10-24T05:00:00.000Z');

  it('texts a late employee once with the payroll amount', async () => {
    const { service, sendPlain, prisma } = harness();
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).toHaveBeenCalledWith(
      'org-1',
      '01711111111',
      expect.stringContaining('Cut Tk 1000'),
      expect.objectContaining({ name: 'Late SMS' }),
    );
    expect(prisma.attendanceLateSms.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'sent' }) }),
    );
  });

  it('does not text again after a successful send', async () => {
    const { service, sendPlain } = harness({
      existing: { id: 'sms-1', status: 'sent', updatedAt: now },
    });
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).not.toHaveBeenCalled();
  });

  it('does not text someone who is not late', async () => {
    const { service, sendPlain, prisma } = harness({
      rows: [{ ...todayRow, isLate: false }],
    });
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).not.toHaveBeenCalled();
    expect(prisma.attendanceLateSms.create).not.toHaveBeenCalled();
  });

  it('waits for a mobile instead of locking the day', async () => {
    const { service, sendPlain, prisma } = harness({ phone: null });
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).not.toHaveBeenCalled();
    expect(prisma.attendanceLateSms.create).not.toHaveBeenCalled();
  });

  it('does not text when the switch is off', async () => {
    const { service, sendPlain, prisma } = harness({
      settings: { lateSmsEnabled: false },
    });
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).not.toHaveBeenCalled();
    expect(prisma.attendanceLateSms.findUnique).not.toHaveBeenCalled();
  });

  it('ignores a late day older than yesterday', async () => {
    const { service, sendPlain, attendance } = harness();
    await service.consider('org-1', 'emp-1', now, '2026-10-01');
    expect(sendPlain).not.toHaveBeenCalled();
    expect(attendance.listDaily).not.toHaveBeenCalled();
  });

  it('releases a failed row when the day is no longer late', async () => {
    const { service, sendPlain, prisma } = harness({
      rows: [{ ...todayRow, isLate: false }],
      existing: {
        id: 'sms-1',
        status: 'failed',
        error: 'gateway down',
        updatedAt: now,
      },
    });
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).not.toHaveBeenCalled();
    expect(prisma.attendanceLateSms.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'skipped', error: 'Day is not late' }),
      }),
    );
  });

  it('texts yesterday when that punch was missed', async () => {
    const { service, sendPlain, attendance } = harness({
      rows: [{ ...todayRow, date: '2026-10-23' }],
    });
    await service.consider('org-1', 'emp-1', now, '2026-10-23');
    expect(attendance.listDaily).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ from: '2026-10-01', to: '2026-10-23' }),
    );
    expect(sendPlain).toHaveBeenCalled();
  });

  it('counts lates from the pay cycle start, not the 1st', async () => {
    const { service, attendance, payroll } = harness({
      settings: { payCycleStartDay: 26 },
    });
    await service.consider('org-1', 'emp-1', now);
    expect(attendance.listDaily).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ from: '2026-09-26', to: '2026-10-24' }),
    );
    expect(payroll.lateSalaryCut).toHaveBeenCalledWith(
      'org-1',
      'emp-1',
      '2026-10',
      1,
    );
  });

  it('starts the next payroll month after the cycle end day', async () => {
    const { service, attendance, payroll } = harness({
      settings: { payCycleStartDay: 20 },
    });
    await service.consider('org-1', 'emp-1', now);
    expect(attendance.listDaily).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ from: '2026-10-20', to: '2026-10-24' }),
    );
    expect(payroll.lateSalaryCut).toHaveBeenCalledWith(
      'org-1',
      'emp-1',
      '2026-11',
      1,
    );
  });

  it('retries after the day counts as late again', async () => {
    const { service, sendPlain, prisma } = harness({
      existing: {
        id: 'sms-1',
        status: 'skipped',
        error: 'Day is not late',
        updatedAt: now,
      },
    });
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).toHaveBeenCalled();
    expect(prisma.attendanceLateSms.updateMany).toHaveBeenCalled();
  });

  it('does not send a second time when the gateway log already has this text', async () => {
    const { service, sendPlain, prisma } = harness({
      existing: {
        id: 'sms-1',
        status: 'failed',
        error: 'timeout',
        updatedAt: now,
      },
      alreadySent: { id: 'log-1' },
    });
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).not.toHaveBeenCalled();
    expect(prisma.attendanceLateSms.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'sent' }),
      }),
    );
  });

  it('does not claim a row when the gateway is off', async () => {
    const { service, prisma, sendPlain } = harness();
    prisma.smsIntegration.findUnique.mockResolvedValue({
      enabled: false,
      credentialsEnc: null,
    });
    await service.consider('org-1', 'emp-1', now);
    expect(sendPlain).not.toHaveBeenCalled();
    expect(prisma.attendanceLateSms.create).not.toHaveBeenCalled();
  });

  it('marks an invalid mobile as skipped', async () => {
    const { service, prisma, sendPlain } = harness();
    sendPlain.mockRejectedValue(new BadRequestException('Invalid mobile number'));
    await service.consider('org-1', 'emp-1', now);
    expect(prisma.attendanceLateSms.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'skipped' }),
      }),
    );
  });
});
