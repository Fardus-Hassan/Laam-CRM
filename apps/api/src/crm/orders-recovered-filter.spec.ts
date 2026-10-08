import { OrdersService } from './orders.service';

type ListWhere = { AND?: unknown[] };

const buildListWhere = (query: Record<string, unknown>) =>
  (
    OrdersService.prototype as unknown as {
      buildListWhere: (
        org: string,
        q: Record<string, unknown>,
      ) => Promise<ListWhere>;
    }
  ).buildListWhere.call({}, 'org-1', query);

const toListItem = (row: Record<string, unknown>) =>
  (
    OrdersService.prototype as unknown as {
      toListItem: (r: Record<string, unknown>) => {
        recoveredFromIncomplete?: boolean;
      };
    }
  ).toListItem.call({}, row);

const baseRow = {
  id: 'o1',
  orderNumber: 'ORD-1',
  status: 'confirmed',
  customerName: 'A',
  customerPhone: '01700000000',
  source: 'website',
  itemsCount: 1,
  amount: 1000,
  paymentStatus: 'cod',
  assignedAgentName: null,
  shippingArea: 'Dhaka',
  createdAt: new Date('2026-09-01T00:00:00Z'),
  updatedAt: new Date('2026-09-01T00:00:00Z'),
};

describe('Recovered from Incomplete', () => {
  it('filters to team-recovered orders only', async () => {
    const where = await buildListWhere({ recoveredFromIncomplete: true });
    expect(where.AND).toContainEqual({
      incompleteResolvedAt: { not: null },
      OR: [
        { incompleteResolvedVia: null },
        { incompleteResolvedVia: { not: 'customer' } },
      ],
    });
  });

  it('matches a UTM property and value without dropping other filters', async () => {
    const where = (await buildListWhere({
      utmProperty: 'utm_id',
      utmValue: '12345678',
      district: 'Dhaka',
    })) as { utmId?: { equals: string; mode: string }; AND?: unknown[] };
    expect(where.utmId).toEqual({
      equals: '12345678',
      mode: 'insensitive',
    });
    expect(where.AND).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          OR: expect.arrayContaining([
            expect.objectContaining({ district: expect.anything() }),
          ]),
        }),
      ]),
    );
  });

  it('ignores an unknown UTM property', async () => {
    const where = await buildListWhere({
      utmProperty: 'password',
      utmValue: '12345678',
    });
    expect(JSON.stringify(where)).not.toContain('12345678');
  });

  it('adds nothing when the filter is off', async () => {
    const where = await buildListWhere({});
    expect(JSON.stringify(where)).not.toContain('incompleteResolvedAt');
  });

  it('flags team recoveries but not shopper self-completes', () => {
    const resolvedAt = new Date('2026-09-02T00:00:00Z');
    expect(
      toListItem({
        ...baseRow,
        incompleteResolvedAt: resolvedAt,
        incompleteResolvedVia: 'team',
      }).recoveredFromIncomplete,
    ).toBe(true);
    expect(
      toListItem({
        ...baseRow,
        incompleteResolvedAt: resolvedAt,
        incompleteResolvedVia: 'customer',
      }).recoveredFromIncomplete,
    ).toBeUndefined();
    expect(toListItem(baseRow).recoveredFromIncomplete).toBeUndefined();
  });
});
