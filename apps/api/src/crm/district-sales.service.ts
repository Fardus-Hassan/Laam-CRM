import { BadRequestException, Injectable } from '@nestjs/common';
import {
  INCOMPLETE_ORDER_STATUS,
  listDistrictOptions,
  matchAddressLocation,
} from '@laam/types';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type DistrictSalesRow = {
  name: string;
  orders: number;
  amount: number;
};

@Injectable()
export class DistrictSalesService {
  constructor(private readonly prisma: PrismaService) {}

  async get(
    organizationId: string,
    from: string,
    to: string,
    websiteStoreIds: string[] = [],
  ) {
    if (!ISO_DATE.test(from) || !ISO_DATE.test(to) || from > to) {
      throw new BadRequestException('Choose a valid date range');
    }
    const start = new Date(`${from}T00:00:00+06:00`);
    const end = new Date(`${to}T23:59:59.999+06:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Choose a valid date range');
    }

    const storeIds = websiteStoreIds
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 50);
    const where: Prisma.OrderWhereInput = {
      organizationId,
      deletedAt: null,
      status: { notIn: [INCOMPLETE_ORDER_STATUS, 'cancelled'] },
      createdAt: { gte: start, lte: end },
    };
    if (storeIds.length) where.websiteStoreId = { in: storeIds };

    const orders = await this.prisma.order.findMany({
      where,
      select: {
        amount: true,
        district: true,
        shippingArea: true,
        shippingAddress: true,
        pathaoCity: true,
      },
    });

    const names = listDistrictOptions().map((option) => option.value);
    const buckets = new Map(
      names.map((name) => [name, { orders: 0, amount: 0 }]),
    );
    let unassignedOrders = 0;
    let unassignedAmount = 0;

    for (const order of orders) {
      const text = [
        order.district,
        order.shippingArea,
        order.shippingAddress,
        order.pathaoCity,
      ]
        .filter(Boolean)
        .join(' ');
      const hit = matchAddressLocation(text);
      const amount = Number(order.amount ?? 0);
      const bucket = hit ? buckets.get(hit.district) : undefined;
      if (!bucket) {
        unassignedOrders += 1;
        unassignedAmount += amount;
        continue;
      }
      bucket.orders += 1;
      bucket.amount += amount;
    }

    const districts: DistrictSalesRow[] = names.map((name) => {
      const bucket = buckets.get(name)!;
      return {
        name,
        orders: bucket.orders,
        amount: Math.round(bucket.amount),
      };
    });

    return {
      from,
      to,
      totals: {
        orders: orders.length,
        amount: Math.round(
          orders.reduce((sum, order) => sum + Number(order.amount ?? 0), 0),
        ),
      },
      unassigned: {
        orders: unassignedOrders,
        amount: Math.round(unassignedAmount),
      },
      districts,
    };
  }
}
