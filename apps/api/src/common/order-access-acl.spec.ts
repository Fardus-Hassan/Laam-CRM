import {
  canAccessOrder,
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
  });

  it('is unrestricted by default', () => {
    const acl = orderAccessFromRoleRow(null);
    expect(canAccessOrder(acl, 'u1', { status: 'confirmed' })).toBe(true);
    expect(orderAccessWhere(acl, 'u1')).toEqual([]);
  });
});
