import { AttendanceService } from './attendance.service';

describe('AttendanceService', () => {
  const organizationId = 'org-1';

  function createService(
    prisma: Record<string, unknown>,
    notifications: Record<string, unknown> = {
      wasRecentlyNotified: jest.fn().mockResolvedValue(false),
      notifySafe: jest.fn(),
    },
    leave: Record<string, unknown> = {},
  ) {
    return new AttendanceService(prisma as never, notifications as never, {
      getAttendanceOffDays: jest.fn().mockResolvedValue({
        holidays: new Set(),
        leaveByEmployee: new Map(),
        leaveMetaByEmployee: new Map(),
      }),
      ...leave,
    } as never, {
      getEffectiveScheduleMap: jest.fn().mockResolvedValue(new Map()),
    } as never, {} as never, {} as never, {} as never, {
      recordHrEdit: jest.fn().mockResolvedValue(undefined),
    } as never, {
      record: jest.fn().mockResolvedValue(undefined),
    } as never);
  }

  it('creates device with uppercased serial', async () => {
    const create = jest.fn().mockResolvedValue({
      id: 'd1',
      name: 'HQ SF2A',
      shortName: 'SF2A',
      serialNumber: 'NYU7260505008',
      brandName: 'ZKTeco',
      deviceModel: 'SenseFace 2A',
      locationName: 'HQ',
      enabled: true,
      lastSeenAt: null,
      lastError: null,
      createdAt: new Date('2026-09-07T00:00:00.000Z'),
      updatedAt: new Date('2026-09-07T00:00:00.000Z'),
    });
    const service = createService({
      attendanceDevice: {
        findUnique: jest.fn().mockResolvedValue(null),
        create,
      },
    });

    const device = await service.createDevice(organizationId, {
      name: 'HQ SF2A',
      shortName: 'SF2A',
      serialNumber: 'nyu7260505008',
      deviceModel: 'SenseFace 2A',
      locationName: 'HQ',
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serialNumber: 'NYU7260505008',
          organizationId,
        }),
      }),
    );
    expect(device.serialNumber).toBe('NYU7260505008');
  });

  it('ingests ATTLOG for a registered enabled device', async () => {
    const punchCreate = jest.fn().mockResolvedValue({});
    const service = createService({
      attendanceDevice: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'd1',
          organizationId,
          enabled: true,
          serialNumber: 'NYU7260505008',
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      attendanceEmployee: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'e1', devicePin: '1001', name: 'Rafi' },
        ]),
      },
      attendancePunch: {
        create: punchCreate,
      },
    });

    const result = await service.ingestAttLog(
      'nyu7260505008',
      '1001\t2026-09-07 10:15:30\t0\t1',
    );

    expect(result.accepted).toBe(1);
    expect(punchCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId,
          devicePin: '1001',
          employeeId: 'e1',
          serialNumber: 'NYU7260505008',
        }),
      }),
    );
  });

  it('ignores unknown or disabled devices', async () => {
    const service = createService({
      attendanceDevice: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    });
    expect(await service.ingestAttLog('UNKNOWN', '1001\t2026-09-07 10:15:30\t0\t1')).toEqual({
      accepted: 0,
    });
  });

  it('creates a manual correction punch in Bangladesh local time', async () => {
    const create = jest.fn().mockResolvedValue({
      id: 'p1',
      serialNumber: 'MANUAL',
      devicePin: '1001',
      deviceId: null,
      employeeId: 'e1',
      punchedAt: new Date('2026-09-10T04:00:00.000Z'), // 10:00 BD
      statusCode: 0,
      verifyType: 1,
      createdAt: new Date('2026-09-10T05:00:00.000Z'),
      device: null,
      employee: { name: 'Rafi' },
    });
    const service = createService({
      attendanceEmployee: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'e1',
          devicePin: '1001',
          name: 'Rafi',
          isActive: true,
        }),
      },
      attendancePunch: { create },
    });

    const punch = await service.createManualPunch(organizationId, 'user-1', {
      employeeId: 'e1',
      date: '2026-09-10',
      time: '10:00',
      note: 'Missed device check-in',
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serialNumber: 'MANUAL',
          devicePin: '1001',
          employeeId: 'e1',
          punchedAt: new Date('2026-09-10T04:00:00.000Z'),
          rawLine: expect.stringContaining('Missed device check-in'),
        }),
      }),
    );
    expect(punch.serialNumber).toBe('MANUAL');
    expect(punch.employeeName).toBe('Rafi');
  });

  it('rejects future manual punches', async () => {
    const service = createService({
      attendanceEmployee: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'e1',
          devicePin: '1001',
          name: 'Rafi',
          isActive: true,
        }),
      },
    });

    await expect(
      service.createManualPunch(organizationId, 'user-1', {
        employeeId: 'e1',
        date: '2099-01-01',
        time: '10:00',
        note: 'Future punch should fail',
      }),
    ).rejects.toThrow(/future/i);
  });

  it('deletes only MANUAL punches', async () => {
    const update = jest.fn().mockResolvedValue({});
    const service = createService({
      attendancePunch: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'p1',
          serialNumber: 'MANUAL',
          organizationId,
          rawLine: 'manual|user-1|note',
        }),
        update,
      },
    });
    await service.deletePunch(organizationId, 'p1', 'hr-1');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'p1' },
        data: expect.objectContaining({
          deletedByUserId: 'hr-1',
          deletedAt: expect.any(Date),
        }),
      }),
    );

    const serviceDevice = createService({
      attendancePunch: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'p2',
          serialNumber: 'NYU7260505008',
          organizationId,
        }),
        update: jest.fn(),
      },
    });
    await expect(
      serviceDevice.deletePunch(organizationId, 'p2', 'hr-1'),
    ).rejects.toThrow(/manual correction/i);
  });

  it('creates a correction request for a linked employee', async () => {
    const create = jest.fn().mockResolvedValue({
      id: 'cr1',
      organizationId,
      employeeId: 'e1',
      requestedByUserId: 'user-1',
      date: '2026-09-09',
      checkInTime: '10:05',
      checkOutTime: null,
      reason: 'Device missed check-in',
      status: 'pending',
      reviewNote: null,
      reviewedByUserId: null,
      reviewedAt: null,
      createdAt: new Date('2026-09-10T04:00:00.000Z'),
      updatedAt: new Date('2026-09-10T04:00:00.000Z'),
      employee: { name: 'Rafi', devicePin: '1001' },
    });
    const notifySafe = jest.fn();
    const service = createService(
      {
        attendanceEmployee: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'e1',
            name: 'Rafi',
            devicePin: '1001',
            isActive: true,
          }),
        },
        attendanceCorrectionRequest: {
          findFirst: jest.fn().mockResolvedValue(null),
          create,
        },
      },
      { wasRecentlyNotified: jest.fn(), notifySafe },
    );

    const row = await service.createCorrectionRequest(organizationId, 'user-1', {
      date: '2026-09-09',
      checkInTime: '10:05',
      checkOutTime: null,
      reason: 'Device missed check-in',
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId,
          employeeId: 'e1',
          status: 'pending',
          checkInTime: '10:05',
        }),
      }),
    );
    expect(row.status).toBe('pending');
    expect(row.employeeName).toBe('Rafi');
    expect(notifySafe).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'attendance_alert',
        title: expect.stringContaining('Correction request'),
        href: '/dashboard/hr/corrections',
        excludeUserId: 'user-1',
      }),
    );
  });

  it('rejects duplicate pending correction for same date', async () => {
    const service = createService({
      attendanceEmployee: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'e1',
          name: 'Rafi',
          devicePin: '1001',
          isActive: true,
        }),
      },
      attendanceCorrectionRequest: {
        findFirst: jest.fn().mockResolvedValue({ id: 'cr-existing' }),
      },
    });

    await expect(
      service.createCorrectionRequest(organizationId, 'user-1', {
        date: '2026-09-09',
        checkInTime: '10:00',
        checkOutTime: null,
        reason: 'Already pending',
      }),
    ).rejects.toThrow(/pending correction/i);
  });

  it('approves correction by creating MANUAL punches', async () => {
    const punchCreate = jest.fn().mockResolvedValue({
      id: 'p1',
      serialNumber: 'MANUAL',
      devicePin: '1001',
      deviceId: null,
      employeeId: 'e1',
      punchedAt: new Date('2026-09-09T04:05:00.000Z'),
      statusCode: 0,
      verifyType: 1,
      createdAt: new Date('2026-09-10T05:00:00.000Z'),
      device: null,
      employee: { name: 'Rafi' },
    });
    const update = jest.fn().mockResolvedValue({
      id: 'cr1',
      organizationId,
      employeeId: 'e1',
      requestedByUserId: 'user-1',
      date: '2026-09-09',
      checkInTime: '10:05',
      checkOutTime: '19:00',
      reason: 'Missed punches',
      status: 'approved',
      reviewNote: 'OK',
      reviewedByUserId: 'hr-1',
      reviewedAt: new Date('2026-09-10T06:00:00.000Z'),
      createdAt: new Date('2026-09-10T04:00:00.000Z'),
      updatedAt: new Date('2026-09-10T06:00:00.000Z'),
      employee: { name: 'Rafi', devicePin: '1001' },
    });
    const notifyCreate = jest.fn().mockResolvedValue({});
    const service = createService(
      {
        attendanceCorrectionRequest: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'cr1',
            organizationId,
            employeeId: 'e1',
            requestedByUserId: 'user-1',
            date: '2026-09-09',
            checkInTime: '10:05',
            checkOutTime: '19:00',
            reason: 'Missed punches',
            status: 'pending',
            employee: {
              id: 'e1',
              devicePin: '1001',
              name: 'Rafi',
              isActive: true,
            },
          }),
          update,
        },
        attendanceEmployee: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'e1',
            devicePin: '1001',
            name: 'Rafi',
            isActive: true,
          }),
        },
        attendancePunch: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: punchCreate,
        },
      },
      {
        wasRecentlyNotified: jest.fn(),
        notifySafe: jest.fn(),
        create: notifyCreate,
      },
    );

    const row = await service.reviewCorrectionRequest(
      organizationId,
      'cr1',
      'hr-1',
      'approved',
      { reviewNote: 'OK' },
    );

    expect(punchCreate).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'approved',
          reviewedByUserId: 'hr-1',
        }),
      }),
    );
    expect(row.status).toBe('approved');
    expect(notifyCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'system',
        title: expect.stringMatching(/approved/i),
      }),
    );
  });

  it('rejects correction without creating punches', async () => {
    const punchCreate = jest.fn();
    const update = jest.fn().mockResolvedValue({
      id: 'cr1',
      organizationId,
      employeeId: 'e1',
      requestedByUserId: 'user-1',
      date: '2026-09-09',
      checkInTime: '10:05',
      checkOutTime: null,
      reason: 'Missed',
      status: 'rejected',
      reviewNote: 'Not enough proof',
      reviewedByUserId: 'hr-1',
      reviewedAt: new Date('2026-09-10T06:00:00.000Z'),
      createdAt: new Date('2026-09-10T04:00:00.000Z'),
      updatedAt: new Date('2026-09-10T06:00:00.000Z'),
      employee: { name: 'Rafi', devicePin: '1001' },
    });
    const notifyCreate = jest.fn().mockResolvedValue({});
    const service = createService(
      {
        attendanceCorrectionRequest: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'cr1',
            organizationId,
            employeeId: 'e1',
            requestedByUserId: 'user-1',
            date: '2026-09-09',
            checkInTime: '10:05',
            checkOutTime: null,
            reason: 'Missed',
            status: 'pending',
            employee: { id: 'e1', devicePin: '1001', name: 'Rafi', isActive: true },
          }),
          update,
        },
        attendancePunch: { create: punchCreate },
      },
      {
        wasRecentlyNotified: jest.fn(),
        notifySafe: jest.fn(),
        create: notifyCreate,
      },
    );

    const row = await service.reviewCorrectionRequest(
      organizationId,
      'cr1',
      'hr-1',
      'rejected',
      { reviewNote: 'Not enough proof' },
    );

    expect(punchCreate).not.toHaveBeenCalled();
    expect(row.status).toBe('rejected');
    expect(notifyCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        title: expect.stringMatching(/rejected/i),
      }),
    );
  });

  it('notifies late/absent when alert window is open', async () => {
    const notifySafe = jest.fn();
    const wasRecentlyNotified = jest.fn().mockResolvedValue(false);
    const today = '2026-09-10';
    // 12:00 BD = 06:00 UTC — past 10:10 cutoff
    jest.useFakeTimers().setSystemTime(new Date('2026-09-10T06:00:00.000Z'));

    const service = createService(
      {
        attendanceEmployee: {
          groupBy: jest.fn().mockResolvedValue([{ organizationId }]),
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'e1',
              name: 'Rafi',
              devicePin: '1001',
              isActive: true,
            },
            {
              id: 'e2',
              name: 'Nila',
              devicePin: '1002',
              isActive: true,
            },
          ]),
        },
        attendancePolicy: {
          findUnique: jest.fn().mockResolvedValue({
            workStartTime: '10:00',
            workEndTime: '19:00',
            lateGraceMinutes: 10,
            earlyLeaveGraceMinutes: 10,
            weekendDays: [5, 6],
            timezone: 'Asia/Dhaka',
          }),
        },
        attendancePunch: {
          findMany: jest.fn().mockResolvedValue([
            {
              employeeId: 'e1',
              devicePin: '1001',
              punchedAt: new Date('2026-09-10T04:30:00.000Z'), // 10:30 BD late
            },
          ]),
        },
      },
      { wasRecentlyNotified, notifySafe },
    );

    await service.scanAndNotifyLateAbsent();

    expect(wasRecentlyNotified).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId,
        type: 'attendance_alert',
        hrefContains: today,
      }),
    );
    expect(notifySafe).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId,
        type: 'attendance_alert',
        title: expect.stringMatching(/absent|late/i),
        href: `/dashboard/hr/attendance?date=${today}`,
      }),
    );

    jest.useRealTimers();
  });

  it('skips late/absent notify before alert cutoff', async () => {
    const notifySafe = jest.fn();
    // 09:00 BD = 03:00 UTC — before 10:10 cutoff
    jest.useFakeTimers().setSystemTime(new Date('2026-09-10T03:00:00.000Z'));

    const service = createService(
      {
        attendanceEmployee: {
          groupBy: jest.fn().mockResolvedValue([{ organizationId }]),
          findMany: jest.fn().mockResolvedValue([
            { id: 'e1', name: 'Rafi', devicePin: '1001', isActive: true },
          ]),
        },
        attendancePolicy: {
          findUnique: jest.fn().mockResolvedValue({
            workStartTime: '10:00',
            workEndTime: '19:00',
            lateGraceMinutes: 10,
            earlyLeaveGraceMinutes: 10,
            weekendDays: [5, 6],
            timezone: 'Asia/Dhaka',
          }),
        },
        attendancePunch: { findMany: jest.fn().mockResolvedValue([]) },
      },
      {
        wasRecentlyNotified: jest.fn(),
        notifySafe,
      },
    );

    await service.scanAndNotifyLateAbsent();
    expect(notifySafe).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('notifies early leave even before late/absent grace window', async () => {
    const notifySafe = jest.fn();
    const wasRecentlyNotified = jest.fn().mockResolvedValue(false);
    // 09:00 BD — before start+grace, so late/absent are not in badgeCount
    jest.useFakeTimers().setSystemTime(new Date('2026-09-10T03:00:00.000Z'));

    const service = createService(
      {
        attendanceEmployee: {
          groupBy: jest.fn().mockResolvedValue([{ organizationId }]),
          findMany: jest.fn().mockResolvedValue([
            { id: 'e1', name: 'Rafi', devicePin: '1001', isActive: true },
          ]),
        },
        attendancePolicy: {
          findUnique: jest.fn().mockResolvedValue({
            workStartTime: '10:00',
            workEndTime: '19:00',
            lateGraceMinutes: 10,
            earlyLeaveGraceMinutes: 0,
            weekendDays: [5, 6],
            timezone: 'Asia/Dhaka',
          }),
        },
        attendancePunch: {
          findMany: jest.fn().mockResolvedValue([
            {
              employeeId: 'e1',
              devicePin: '1001',
              punchedAt: new Date('2026-09-10T04:00:00.000Z'), // 10:00 BD in
            },
            {
              employeeId: 'e1',
              devicePin: '1001',
              punchedAt: new Date('2026-09-10T06:00:00.000Z'), // 12:00 BD early out
            },
          ]),
        },
      },
      { wasRecentlyNotified, notifySafe },
    );

    await service.scanAndNotifyLateAbsent();

    expect(notifySafe).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'attendance_alert',
        title: expect.stringMatching(/early leave/i),
      }),
    );
    jest.useRealTimers();
  });
});
