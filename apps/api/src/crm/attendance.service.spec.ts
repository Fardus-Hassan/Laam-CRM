import { AttendanceService } from './attendance.service';

describe('AttendanceService', () => {
  const organizationId = 'org-1';

  function createService(prisma: Record<string, unknown>) {
    return new AttendanceService(prisma as never);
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
});
