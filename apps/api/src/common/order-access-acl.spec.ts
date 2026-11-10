import {
  canAccessOrder,
  isOrderLookupSearch,
  normalizeOrderAccess,
  orderAccessFromRoleRow,
  orderAccessWhere,
} from './order-access-acl';

describe('order access ACL', () => {
  it('keeps "assigned only" even when statuses are unrestricted', () => {
    expect(
      orderAccessFromRoleRow({ restrictOrderAccess: false, orderAssignedOnly: true }),
    ).toEqual({ restricted: false, allowedSlugs: [], assignedOnly: true });
  });

  it('allows only orders where the user is sales or logistic assignee', () => {
    const acl = normalizeOrderAccess({ assignedOnly: true });
    expect(canAccessOrder(acl, 'u1', { status: 'pending', assignedUserId: 'u1' })).toBe(true);
    expect(
      canAccessOrder(acl, 'u1', { status: 'pending', logisticAssignedUserId: 'u1' }),
    ).toBe(true);
    expect(canAccessOrder(acl, 'u1', { status: 'pending', assignedUserId: 'u2' })).toBe(false);
    expect(canAccessOrder(acl, 'u1', { status: 'pending' })).toBe(false);
  });

  it('lets agents open searched orders that are not assigned to them', () => {
    const acl = normalizeOrderAccess({
      restricted: true,
      allowedSlugs: ['pending'],
      assignedOnly: true,
    });
    expect(
      canAccessOrder(
        acl,
        'u1',
        { status: 'pending', assignedUserId: 'u2' },
        { enforceAssigned: false },
      ),
    ).toBe(true);
    expect(
      canAccessOrder(
        acl,
        'u1',
        { status: 'confirmed', assignedUserId: 'u2' },
        { enforceAssigned: false },
      ),
    ).toBe(false);
  });

  it('treats phone / order number queries as lookup searches', () => {
    expect(isOrderLookupSearch('01712345678')).toBe(true);
    expect(isOrderLookupSearch('ORD-1042')).toBe(true);
    expect(isOrderLookupSearch('Rahim')).toBe(true);
    expect(isOrderLookupSearch('ab')).toBe(false);
    expect(isOrderLookupSearch('')).toBe(false);
  });

  it('combines status allow-list with assigned only', () => {
    const acl = normalizeOrderAccess({
      restricted: true,
      allowedSlugs: ['incomplete'],
      assignedOnly: true,
    });
    expect(
      canAccessOrder(acl, 'u1', { status: 'incomplete', assignedUserId: 'u1' }),
    ).toBe(true);
    expect(
      canAccessOrder(acl, 'u1', { status: 'confirmed', assignedUserId: 'u1' }),
    ).toBe(false);
    expect(orderAccessWhere(acl, 'u1')).toEqual([
      { status: { in: ['incomplete'] } },
      { OR: [{ assignedUserId: 'u1' }, { logisticAssignedUserId: 'u1' }] },
    ]);
    expect(orderAccessWhere(acl, 'u1', { enforceAssigned: false })).toEqual([
      { status: { in: ['incomplete'] } },
    ]);
  });

  it('is unrestricted by default', () => {
    const acl = orderAccessFromRoleRow(null);
    expect(canAccessOrder(acl, 'u1', { status: 'confirmed' })).toBe(true);
    expect(orderAccessWhere(acl, 'u1')).toEqual([]);
  });
});
