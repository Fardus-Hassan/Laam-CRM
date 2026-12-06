import { BadRequestException } from '@nestjs/common';

import { DistrictSalesService } from './district-sales.service';

function serviceWith(orders: Array<Record<string, unknown>>) {
  const prisma = {
    order: {
      findMany: jest.fn(async () => orders),
    },
  };
  return new DistrictSalesService(prisma as never);
}

describe('DistrictSalesService', () => {
  it('rejects a bad date range', async () => {
    const service = serviceWith([]);
    await expect(service.get('org1', '2026-10-11', '2026-10-05')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('keeps every district and parks unmatched orders separately', async () => {
    const service = serviceWith([
      {
        amount: 1200,
        district: 'Dhaka',
        shippingArea: null,
        shippingAddress: null,
        pathaoCity: null,
      },
      {
        amount: 500,
        district: null,
        shippingArea: null,
        shippingAddress: 'House 4, Chittagong',
        pathaoCity: null,
      },
      {
        amount: 300,
        district: null,
        shippingArea: null,
        shippingAddress: 'unknown lane',
        pathaoCity: null,
      },
    ]);

    const result = await service.get('org1', '2026-10-05', '2026-10-11');

    expect(result.districts).toHaveLength(64);
    expect(result.districts.find((row) => row.name === 'Dhaka')).toEqual({
      name: 'Dhaka',
      orders: 1,
      amount: 1200,
    });
    expect(result.districts.find((row) => row.name === 'Chittagong')).toMatchObject({
      orders: 1,
      amount: 500,
    });
    expect(result.unassigned).toEqual({ orders: 1, amount: 300 });
    expect(result.totals).toEqual({ orders: 3, amount: 2000 });
  });

  it('leaves out incomplete and cancelled orders', async () => {
    const findMany = jest.fn(async () => []);
    const service = new DistrictSalesService({ order: { findMany } } as never);

    await service.get('org1', '2026-10-05', '2026-10-11');

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          status: { notIn: ['incomplete', 'cancelled'] },
        }),
      }),
    );
  });
});
