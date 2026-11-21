import { ConflictException, NotFoundException } from '@nestjs/common';

import { RosterService } from './roster.service';

function makeService(opts: {
  exists?: boolean;
  rosterDays?: number;
  prefs?: number;
  total?: number;
  pastAssignments?: Array<{ shiftTemplateId: string }>;
  pastPrefs?: Array<{ shiftTemplateId: string }>;
}) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue(opts.exists === false ? [] : [{ id: 't1' }]),
    rosterAssignment: { count: jest.fn().mockResolvedValue(opts.rosterDays ?? 0) },
    employeeRosterPreference: { count: jest.fn().mockResolvedValue(opts.prefs ?? 0) },
    shiftTemplate: {
      count: jest.fn().mockResolvedValue(opts.total ?? 3),
      delete: jest.fn().mockResolvedValue({}),
    },
  };
  const existing = {
    id: 't1',
    organizationId: 'org',
    code: 'sp10',
    name: 'Special 10',
    startTime: '10:00',
    endTime: '20:00',
    bufferMinutes: 10,
    color: null,
    isActive: true,
    sortOrder: 100,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    shiftTemplate: {
      findFirst: jest.fn().mockResolvedValue(existing),
      update: jest.fn(({ data }) => Promise.resolve({ ...existing, ...data })),
    },
    rosterAssignment: {
      groupBy: jest.fn().mockResolvedValue(opts.pastAssignments ?? []),
    },
    employeeRosterPreference: {
      groupBy: jest.fn().mockResolvedValue(opts.pastPrefs ?? []),
    },
  };
  const service = new RosterService(prisma as never, {} as never);
  return { service, prisma, tx };
}

describe('RosterService shift template delete', () => {
  it('deletes an unused template and reports zero cleared links', async () => {
    const { service, tx } = makeService({});
    await expect(service.deleteTemplate('org', 't1')).resolves.toEqual({
      deleted: true,
      id: 't1',
      clearedRosterDays: 0,
      clearedEmployeePrefs: 0,
    });
    expect(tx.shiftTemplate.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
  });

  it('force-deletes when used and reports cleared roster/pref counts', async () => {
    const { service, tx } = makeService({ rosterDays: 4, prefs: 1 });
    await expect(service.deleteTemplate('org', 't1')).resolves.toEqual({
      deleted: true,
      id: 't1',
      clearedRosterDays: 4,
      clearedEmployeePrefs: 1,
    });
    expect(tx.shiftTemplate.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
  });

  it('allows deleting the last template (testing cleanup)', async () => {
    const { service, tx } = makeService({ total: 1 });
    await expect(service.deleteTemplate('org', 't1')).resolves.toEqual({
      deleted: true,
      id: 't1',
      clearedRosterDays: 0,
      clearedEmployeePrefs: 0,
    });
    expect(tx.shiftTemplate.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
  });

  it('404s for another org template', async () => {
    const { service } = makeService({ exists: false });
    await expect(service.deleteTemplate('org', 't1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('RosterService shift template edit', () => {
  it('allows name/color edit even when used on past days', async () => {
    const { service, prisma } = makeService({
      pastAssignments: [{ shiftTemplateId: 't1' }],
    });
    await service.updateTemplate('org', 't1', { name: 'Special Ten', color: '#112233' });
    expect(prisma.shiftTemplate.update).toHaveBeenCalled();
  });

  it('locks hour changes when used on past days', async () => {
    const { service, prisma } = makeService({
      pastPrefs: [{ shiftTemplateId: 't1' }],
    });
    await expect(
      service.updateTemplate('org', 't1', { startTime: '11:00' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.shiftTemplate.update).not.toHaveBeenCalled();
  });

  it('allows hour changes when only future days use it', async () => {
    const { service, prisma } = makeService({});
    await service.updateTemplate('org', 't1', { startTime: '11:00', endTime: '19:00' });
    expect(prisma.shiftTemplate.update).toHaveBeenCalled();
  });
});
