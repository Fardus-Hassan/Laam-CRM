import { ConflictException } from '@nestjs/common';
import {
  DEFAULT_SELF_SERVICE_FIELD_MODES,
  dateOfBirthError,
  normalizeEmployeePhone,
  normalizeNid,
  updateMyProfilePayloadSchema,
} from '@laam/types';

import {
  computeRequestWarnings,
  diffProfileSnapshots,
  EmployeeSelfServiceService,
  isSelfServiceOpen,
  normalizeFieldModes,
  type ProfileSnapshot,
} from './employee-self-service.service';

const snapshot = (over: Partial<ProfileSnapshot> = {}): ProfileSnapshot => ({
  phone: '01711111111',
  address: 'House 1, Road 2, Dhaka',
  emergencyContactName: 'Rahim',
  emergencyContactPhone: null,
  dateOfBirth: '1995-05-10',
  gender: 'male',
  nid: '1234567890',
  name: 'Karim',
  devicePin: '101',
  employeeCode: 'EMP-101',
  email: null,
  department: 'Sales',
  designation: 'Executive',
  employmentType: 'full_time',
  joiningDate: '2024-01-01',
  lastWorkingDate: null,
  managerUserId: null,
  workStartTime: null,
  workEndTime: null,
  imageUrl: null,
  ...over,
});

describe('normalizeFieldModes', () => {
  it('returns defaults for empty or invalid input', () => {
    expect(normalizeFieldModes(null)).toEqual(DEFAULT_SELF_SERVICE_FIELD_MODES);
    expect(normalizeFieldModes('x')).toEqual(DEFAULT_SELF_SERVICE_FIELD_MODES);
  });

  it('keeps valid modes and ignores unknown fields / bad values', () => {
    const out = normalizeFieldModes({
      phone: 'locked',
      nid: 'direct',
      gender: 'bogus',
      bonus: 'direct',
    });
    expect(out.phone).toBe('locked');
    expect(out.nid).toBe('direct');
    expect(out.gender).toBe(DEFAULT_SELF_SERVICE_FIELD_MODES.gender);
    expect(out).not.toHaveProperty('bonus');
  });

  it('opens personal fields but keeps job fields locked by default', () => {
    const out = normalizeFieldModes(null);
    expect(out.phone).toBe('direct');
    expect(out.photo).toBe('direct');
    for (const f of ['name', 'devicePin', 'salary', 'manager'] as const) {
      expect(out[f]).toBe('locked');
    }
    expect(out.rosterShift).toBe('direct');
    expect(out.offDays).toBe('direct');
    expect(out.rosterBoard).toBe('locked');
    expect(normalizeFieldModes({ salary: 'direct' }).salary).toBe('direct');
  });

  it('treats saved legacy "approval" mode as editable', () => {
    expect(
      normalizeFieldModes({ nid: 'approval', photo: 'approval' }),
    ).toMatchObject({
      nid: 'direct',
      photo: 'direct',
    });
  });
});

describe('EmployeeSelfServiceService updateMyProfile', () => {
  function setup(fieldModes: Record<string, string> = {}) {
    const employee = { id: 'e1', name: 'Karim', imageKey: null, ...snapshot() };
    const prisma = {
      employeeSelfServiceSettings: {
        findUnique: jest.fn().mockResolvedValue({
          enabled: true,
          openFrom: null,
          openUntil: null,
          fieldModes,
          updatedAt: new Date(),
        }),
      },
      attendanceEmployee: {
        findFirst: jest.fn().mockResolvedValue(employee),
        update: jest.fn().mockReturnValue('update-op'),
      },
      employeeProfileChangeRequest: {
        create: jest.fn().mockReturnValue('create-op'),
      },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const service = new EmployeeSelfServiceService(
      prisma as never,
      {} as never,
      { create: jest.fn(), notifySafe: jest.fn() } as never,
    );
    return { service, prisma };
  }

  it('saves allowed fields immediately with no approval', async () => {
    const { service, prisma } = setup({ nid: 'approval' });
    const res = await service.updateMyProfile('org-1', 'u-emp', {
      phone: '01822222222',
      nid: '9999999999',
    });
    expect(res).toEqual({ applied: ['phone', 'nid'], pendingApproval: [] });
    expect(prisma.attendanceEmployee.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { phone: '01822222222', nid: '9999999999' },
    });
    expect(prisma.employeeProfileChangeRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: 'applied' }),
    });
  });

  it('refuses fields HR locked', async () => {
    const { service } = setup({ nid: 'locked' });
    await expect(
      service.updateMyProfile('org-1', 'u-emp', { nid: '9999999999' }),
    ).rejects.toThrow(/can't be changed here/);
  });

  function appliers(over: Partial<Record<string, jest.Mock>> = {}) {
    return {
      updateEmployee: jest.fn().mockResolvedValue({}),
      salaryBlockedReason: jest.fn().mockResolvedValue(null),
      setGross: jest.fn().mockResolvedValue({ from: 30000, to: 35000 }),
      ...over,
    };
  }

  it('job fields start locked', async () => {
    const { service } = setup();
    await expect(
      service.updateMyProfile(
        'org-1',
        'u-emp',
        { devicePin: '999' },
        appliers(),
      ),
    ).rejects.toThrow(/Device PIN can't be changed here/);
  });

  it('unlocked job fields save through the HR employee update + history', async () => {
    const { service, prisma } = setup({ name: 'direct', devicePin: 'direct' });
    const a = appliers();
    const res = await service.updateMyProfile(
      'org-1',
      'u-emp',
      { name: 'Karim Uddin', devicePin: '202', phone: '01822222222' },
      a,
    );
    expect(a.updateEmployee).toHaveBeenCalledWith('e1', {
      phone: '01822222222',
      name: 'Karim Uddin',
      devicePin: '202',
    });
    expect(prisma.attendanceEmployee.update).not.toHaveBeenCalled();
    expect(res.applied).toEqual(['phone', 'name', 'devicePin']);
    expect(prisma.employeeProfileChangeRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: 'applied',
        changes: expect.arrayContaining([
          { field: 'devicePin', from: '101', to: '202' },
        ]),
      }),
    });
  });

  it('employees can no longer send their own shift hours', () => {
    expect(
      updateMyProfilePayloadSchema.safeParse({
        workStartTime: '10:00',
        workEndTime: '19:00',
      }).success,
    ).toBe(false);
  });

  it('salary: blocked reason stops the save before anything is written', async () => {
    const { service, prisma } = setup({ salary: 'direct' });
    const a = appliers({
      salaryBlockedReason: jest
        .fn()
        .mockResolvedValue('Salary structure is off'),
    });
    await expect(
      service.updateMyProfile('org-1', 'u-emp', { grossSalaryBdt: 35000 }, a),
    ).rejects.toThrow('Salary structure is off');
    expect(a.setGross).not.toHaveBeenCalled();
    expect(prisma.employeeProfileChangeRequest.create).not.toHaveBeenCalled();
  });

  it('salary: saves gross and records from → to', async () => {
    const { service, prisma } = setup({ salary: 'direct' });
    const a = appliers();
    const res = await service.updateMyProfile(
      'org-1',
      'u-emp',
      { grossSalaryBdt: 35000 },
      a,
    );
    expect(a.setGross).toHaveBeenCalledWith('e1', 35000);
    expect(res.applied).toEqual(['salary']);
    expect(prisma.employeeProfileChangeRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        changes: [{ field: 'salary', from: '30000', to: '35000' }],
      }),
    });
  });

  it('department must be an HR option; employee cannot be own manager', async () => {
    const { service, prisma } = setup({
      department: 'direct',
      manager: 'direct',
    });
    Object.assign(prisma, {
      hrOrgOption: { findFirst: jest.fn().mockResolvedValue(null) },
    });
    await expect(
      service.updateMyProfile(
        'org-1',
        'u-emp',
        { department: 'Made up' },
        appliers(),
      ),
    ).rejects.toThrow(/Pick a department from the list/);
    await expect(
      service.updateMyProfile(
        'org-1',
        'u-emp',
        { managerUserId: 'u-emp' },
        appliers(),
      ),
    ).rejects.toThrow(/own line manager/);
  });
});

describe('isSelfServiceOpen', () => {
  const base = { enabled: true, openFrom: null, openUntil: null };

  it('is closed without settings or when disabled', () => {
    expect(isSelfServiceOpen(null, '2026-09-26')).toBe(true);
    expect(isSelfServiceOpen({ ...base, enabled: false }, '2026-09-26')).toBe(
      false,
    );
  });

  it('is open when enabled with no window', () => {
    expect(isSelfServiceOpen(base, '2026-09-26')).toBe(true);
  });

  it('respects the inclusive date window', () => {
    const row = {
      enabled: true,
      openFrom: '2026-09-10',
      openUntil: '2026-09-20',
    };
    expect(isSelfServiceOpen(row, '2026-09-09')).toBe(false);
    expect(isSelfServiceOpen(row, '2026-09-10')).toBe(true);
    expect(isSelfServiceOpen(row, '2026-09-20')).toBe(true);
    expect(isSelfServiceOpen(row, '2026-09-21')).toBe(false);
  });
});

describe('field validation', () => {
  it('normalizes BD mobiles and keeps foreign E.164', () => {
    expect(normalizeEmployeePhone('01711-111 111')).toBe('01711111111');
    expect(normalizeEmployeePhone('+8801711111111')).toBe('01711111111');
    expect(normalizeEmployeePhone('8801711111111')).toBe('01711111111');
    expect(normalizeEmployeePhone('+971501234567')).toBe('+971501234567');
    expect(normalizeEmployeePhone('01211111111')).toBeNull();
    expect(normalizeEmployeePhone('0171111111')).toBeNull();
    expect(normalizeEmployeePhone('+880171')).toBeNull();
    expect(normalizeEmployeePhone('abc')).toBeNull();
  });

  it('accepts 10/13/17-digit NIDs only', () => {
    expect(normalizeNid('123 456 7890')).toBe('1234567890');
    expect(normalizeNid('1234567890123')).toBe('1234567890123');
    expect(normalizeNid('12345678901234567')).toBe('12345678901234567');
    expect(normalizeNid('12345678901')).toBeNull();
    expect(normalizeNid('12345abcde')).toBeNull();
  });

  it('rejects future, impossible and under-age dates of birth', () => {
    const today = '2026-09-26';
    expect(dateOfBirthError('1995-05-10', today)).toBeNull();
    expect(dateOfBirthError('2027-01-01', today)).toMatch(/future/);
    expect(dateOfBirthError('2023-02-30', today)).toMatch(/real date/);
    expect(dateOfBirthError('2015-01-01', today)).toMatch(/at least 14/);
    expect(dateOfBirthError('2012-09-26', today)).toBeNull();
    expect(dateOfBirthError('2012-09-27', today)).toMatch(/at least 14/);
    expect(dateOfBirthError('1899-12-31', today)).toMatch(/too far/);
  });

  it('payload schema normalizes values and turns blanks into null', () => {
    const parsed = updateMyProfilePayloadSchema.parse({
      phone: '+880 1711-111111',
      nid: '123-456-7890',
      address: '   ',
    });
    expect(parsed).toEqual({
      phone: '01711111111',
      nid: '1234567890',
      address: null,
    });
  });

  it('payload schema rejects bad formats and unknown keys', () => {
    expect(
      updateMyProfilePayloadSchema.safeParse({ phone: '12345' }).success,
    ).toBe(false);
    expect(updateMyProfilePayloadSchema.safeParse({ nid: '12' }).success).toBe(
      false,
    );
    expect(updateMyProfilePayloadSchema.safeParse({ bonus: '1' }).success).toBe(
      false,
    );
    expect(updateMyProfilePayloadSchema.safeParse({ name: ' ' }).success).toBe(
      false,
    );
    expect(
      updateMyProfilePayloadSchema.safeParse({ devicePin: '12 3' }).success,
    ).toBe(false);
    expect(
      updateMyProfilePayloadSchema.safeParse({ email: 'nope' }).success,
    ).toBe(false);
    expect(
      updateMyProfilePayloadSchema.safeParse({ grossSalaryBdt: 100.5 }).success,
    ).toBe(false);
    expect(
      updateMyProfilePayloadSchema.safeParse({
        joiningDate: '2025-05-01',
        lastWorkingDate: '2025-04-01',
      }).success,
    ).toBe(false);
  });
});

describe('diffProfileSnapshots', () => {
  it('lists changed fields only, trimming blanks', () => {
    const before = snapshot();
    const after = snapshot({
      phone: '01822222222',
      address: ' House 1, Road 2, Dhaka ',
      imageUrl: 'u',
    });
    expect(diffProfileSnapshots(before, after)).toEqual([
      { field: 'phone', from: '01711111111', to: '01822222222' },
      { field: 'photo', from: null, to: 'u' },
    ]);
  });
});

describe('computeRequestWarnings', () => {
  const modes = { ...DEFAULT_SELF_SERVICE_FIELD_MODES };

  it('is empty when the profile still holds the old value', () => {
    const changes = [
      { field: 'nid' as const, from: '1234567890', to: '9999999999' },
    ];
    expect(computeRequestWarnings(changes, snapshot(), modes)).toEqual([]);
  });

  it('flags stale values (HR edited after the request)', () => {
    const changes = [
      { field: 'nid' as const, from: '1111111111', to: '9999999999' },
    ];
    expect(computeRequestWarnings(changes, snapshot(), modes)).toEqual([
      { field: 'nid', kind: 'stale', current: '1234567890' },
    ]);
  });

  it('does not flag when the profile already has the requested value', () => {
    const changes = [
      { field: 'nid' as const, from: '1111111111', to: '1234567890' },
    ];
    expect(computeRequestWarnings(changes, snapshot(), modes)).toEqual([]);
  });

  it('flags fields HR has since locked', () => {
    const changes = [
      { field: 'nid' as const, from: '1234567890', to: '9999999999' },
    ];
    expect(
      computeRequestWarnings(changes, snapshot(), { ...modes, nid: 'locked' }),
    ).toEqual([{ field: 'nid', kind: 'locked', current: '1234567890' }]);
  });
});

describe('EmployeeSelfServiceService review', () => {
  const pendingRow = {
    id: 'r1',
    organizationId: 'org-1',
    employeeId: 'e1',
    requestedByUserId: 'u-emp',
    changes: [{ field: 'nid', from: '1234567890', to: '9999999999' }],
    photoUrl: null,
    photoKey: null,
    status: 'pending',
  };

  function setup(
    opts: { claimCount?: number; employee?: Partial<ProfileSnapshot> } = {},
  ) {
    const employee = {
      id: 'e1',
      imageKey: null,
      ...snapshot(),
      ...opts.employee,
    };
    const tx = {
      employeeProfileChangeRequest: {
        updateMany: jest
          .fn()
          .mockResolvedValue({ count: opts.claimCount ?? 1 }),
      },
      attendanceEmployee: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(employee),
        update: jest.fn().mockResolvedValue(employee),
      },
    };
    const prisma = {
      employeeProfileChangeRequest: {
        findFirst: jest.fn().mockResolvedValue(pendingRow),
        findFirstOrThrow: jest.fn().mockResolvedValue({
          ...pendingRow,
          status: 'approved',
          reviewNote: null,
          reviewedByUserId: 'u-hr',
          reviewedAt: new Date(),
          createdAt: new Date(),
          employee: { name: 'Karim', devicePin: '7', ...snapshot() },
        }),
        create: jest.fn().mockResolvedValue({}),
      },
      employeeSelfServiceSettings: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
    };
    const notifications = {
      create: jest.fn().mockResolvedValue({}),
      notifySafe: jest.fn(),
    };
    const storage = { deleteObject: jest.fn().mockResolvedValue(undefined) };
    const service = new EmployeeSelfServiceService(
      prisma as never,
      storage as never,
      notifications as never,
    );
    return { service, prisma, tx, notifications };
  }

  it('applies changes and notifies the employee on approve', async () => {
    const { service, tx, notifications } = setup();
    await service.review('org-1', 'r1', 'u-hr', 'approved');
    expect(tx.attendanceEmployee.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { nid: '9999999999' },
    });
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-emp',
        title: 'Profile change approved',
      }),
    );
  });

  it('rejects a second concurrent review (claim count 0)', async () => {
    const { service, tx } = setup({ claimCount: 0 });
    await expect(
      service.review('org-1', 'r1', 'u-hr', 'approved'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.attendanceEmployee.update).not.toHaveBeenCalled();
  });

  it('blocks approving stale data unless acknowledged', async () => {
    const stale = setup({ employee: { nid: '5555555555' } });
    await expect(
      stale.service.review('org-1', 'r1', 'u-hr', 'approved'),
    ).rejects.toThrow(/changed since the request/);
    expect(stale.tx.attendanceEmployee.update).not.toHaveBeenCalled();

    const ack = setup({ employee: { nid: '5555555555' } });
    await ack.service.review('org-1', 'r1', 'u-hr', 'approved', {
      acknowledgeWarnings: true,
    });
    expect(ack.tx.attendanceEmployee.update).toHaveBeenCalled();
  });

  it('bulk approve skips requests with warnings', async () => {
    const { service } = setup({ employee: { nid: '5555555555' } });
    const res = await service.bulkApprove('org-1', 'u-hr', ['r1', 'r1']);
    expect(res.approved).toEqual([]);
    expect(res.skipped).toHaveLength(1);
    expect(res.skipped[0].reason).toMatch(/changed since the request/);
  });

  it('records HR edits and notifies the linked employee', async () => {
    const { service, prisma, notifications } = setup();
    await service.recordHrEdit({
      organizationId: 'org-1',
      employeeId: 'e1',
      employeeUserId: 'u-emp',
      actorUserId: 'u-hr',
      changes: [{ field: 'phone', from: 'a', to: 'b' }],
    });
    expect(prisma.employeeProfileChangeRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: 'hr_updated',
        requestedByUserId: 'u-hr',
      }),
    });
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-emp',
        title: 'HR updated your profile',
      }),
    );
  });

  it('skips HR edit audit when nothing changed', async () => {
    const { service, prisma } = setup();
    await service.recordHrEdit({
      organizationId: 'org-1',
      employeeId: 'e1',
      employeeUserId: 'u-emp',
      actorUserId: 'u-hr',
      changes: [],
    });
    expect(prisma.employeeProfileChangeRequest.create).not.toHaveBeenCalled();
  });
});

describe('EmployeeSelfServiceService updateMyRoster', () => {
  type Pref = { offDays: number[]; shiftTemplateId?: string | null };
  function setup(opts: {
    maxOffPerDay: number | null;
    maxOffDaysPerWeek?: number;
    others?: number[][];
    mine?: Pref | null;
    shift?: { id: string; isActive: boolean } | null;
  }) {
    const mine = opts.mine
      ? [
          {
            employeeId: 'e1',
            effectiveFrom: '2026-01-01',
            offDays: opts.mine.offDays,
            shiftTemplateId: opts.mine.shiftTemplateId ?? null,
            shiftTemplate: null,
          },
        ]
      : [];
    const preferenceFindMany = jest.fn().mockImplementation(({ where }) =>
      Promise.resolve(
        where.employeeId?.not
          ? (opts.others ?? []).map((offDays, i) => ({
              employeeId: `o${i}`,
              effectiveFrom: '2026-01-01',
              offDays,
            }))
          : mine,
      ),
    );
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      employeeRosterPreference: {
        findMany: preferenceFindMany,
        upsert: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      employeeProfileChangeRequest: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      employeeSelfServiceSettings: {
        findUnique: jest.fn().mockResolvedValue({
          enabled: true,
          openFrom: null,
          openUntil: null,
          fieldModes: {},
          maxOffDaysPerWeek: opts.maxOffDaysPerWeek ?? 2,
          maxOffPerDay: opts.maxOffPerDay,
          updatedAt: new Date(),
        }),
      },
      attendanceEmployee: {
        findFirst: jest.fn().mockResolvedValue({ id: 'e1' }),
      },
      employeeRosterPreference: { findMany: preferenceFindMany },
      shiftTemplate: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          const s = opts.shift;
          if (!s || s.id !== where.id) return Promise.resolve(null);
          if (where.isActive === true && !s.isActive)
            return Promise.resolve(null);
          return Promise.resolve({
            id: s.id,
            name: 'Morning',
            startTime: '09:00',
            endTime: '17:00',
          });
        }),
      },
      $transaction: jest
        .fn()
        .mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const service = new EmployeeSelfServiceService(
      prisma as never,
      {} as never,
      {} as never,
    );
    jest
      .spyOn(
        service as unknown as { rosterSelectionFor: () => Promise<unknown> },
        'rosterSelectionFor',
      )
      .mockResolvedValue({});
    return { service, prisma, tx };
  }

  it('lets HR set any employee past locks and limits, audited as HR', async () => {
    const { service, prisma, tx } = setup({
      maxOffPerDay: 1,
      maxOffDaysPerWeek: 1,
      others: [[5]],
    });
    prisma.employeeSelfServiceSettings.findUnique.mockResolvedValue({
      enabled: false,
      openFrom: null,
      openUntil: null,
      fieldModes: { rosterShift: 'locked', offDays: 'locked' },
      maxOffDaysPerWeek: 1,
      maxOffPerDay: 1,
      updatedAt: new Date(),
    });
    await service.updateEmployeeRoster('org-1', 'e1', 'u-hr', {
      shiftTemplateId: null,
      offDays: [5, 6],
    });
    expect(prisma.attendanceEmployee.findFirst).toHaveBeenCalledWith({
      where: { id: 'e1', organizationId: 'org-1', isActive: true },
    });
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(tx.employeeRosterPreference.upsert).toHaveBeenCalled();
    expect(tx.employeeProfileChangeRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        employeeId: 'e1',
        requestedByUserId: 'u-hr',
      }),
    });
  });

  it('rejects HR edits for an employee outside the org', async () => {
    const { service, prisma } = setup({ maxOffPerDay: null });
    prisma.attendanceEmployee.findFirst.mockResolvedValue(null);
    await expect(
      service.updateEmployeeRoster('org-1', 'other', 'u-hr', {
        shiftTemplateId: null,
        offDays: [],
      }),
    ).rejects.toThrow(/not found/);
  });

  it('blocks a weekday that is already full, checked under a lock', async () => {
    const { service, tx } = setup({ maxOffPerDay: 2, others: [[5], [5, 6]] });
    await expect(
      service.updateMyRoster('org-1', 'u-emp', {
        shiftTemplateId: null,
        offDays: [5],
      }),
    ).rejects.toThrow(/Fri is full/);
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.employeeRosterPreference.upsert).not.toHaveBeenCalled();
  });

  it('allows a day below the limit and no limit at all', async () => {
    const limited = setup({ maxOffPerDay: 2, others: [[5], [5, 6]] });
    await limited.service.updateMyRoster('org-1', 'u-emp', {
      shiftTemplateId: null,
      offDays: [6],
    });
    expect(limited.tx.employeeRosterPreference.upsert).toHaveBeenCalled();

    const open = setup({ maxOffPerDay: null, others: [[5], [5], [5]] });
    await open.service.updateMyRoster('org-1', 'u-emp', {
      shiftTemplateId: null,
      offDays: [5],
    });
    expect(open.tx.employeeRosterPreference.upsert).toHaveBeenCalled();
    expect(open.tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('keeps an already-picked full day when the employee changes something else', async () => {
    const { service, tx } = setup({
      maxOffPerDay: 1,
      others: [[5]],
      mine: { offDays: [5] },
      shift: { id: 's1', isActive: true },
    });
    await service.updateMyRoster('org-1', 'u-emp', {
      shiftTemplateId: 's1',
      offDays: [5],
    });
    expect(tx.employeeRosterPreference.upsert).toHaveBeenCalled();
  });

  it('lets old picks stay above a lowered weekly limit until off days change', async () => {
    const keep = setup({
      maxOffPerDay: null,
      maxOffDaysPerWeek: 1,
      mine: { offDays: [4, 5] },
      shift: { id: 's1', isActive: true },
    });
    await keep.service.updateMyRoster('org-1', 'u-emp', {
      shiftTemplateId: 's1',
      offDays: [4, 5],
    });
    expect(keep.tx.employeeRosterPreference.upsert).toHaveBeenCalled();

    const change = setup({
      maxOffPerDay: null,
      maxOffDaysPerWeek: 1,
      mine: { offDays: [4, 5] },
    });
    await expect(
      change.service.updateMyRoster('org-1', 'u-emp', {
        shiftTemplateId: null,
        offDays: [5, 6],
      }),
    ).rejects.toThrow(/at most 1 off day/);
  });

  it('keeps a shift HR retired, but blocks picking it fresh', async () => {
    const kept = setup({
      maxOffPerDay: null,
      mine: { offDays: [], shiftTemplateId: 's1' },
      shift: { id: 's1', isActive: false },
    });
    await kept.service.updateMyRoster('org-1', 'u-emp', {
      shiftTemplateId: 's1',
      offDays: [3],
    });
    expect(kept.tx.employeeRosterPreference.upsert).toHaveBeenCalled();

    const fresh = setup({
      maxOffPerDay: null,
      shift: { id: 's1', isActive: false },
    });
    await expect(
      fresh.service.updateMyRoster('org-1', 'u-emp', {
        shiftTemplateId: 's1',
        offDays: [],
      }),
    ).rejects.toThrow(/HR may have removed it/);
  });
});
