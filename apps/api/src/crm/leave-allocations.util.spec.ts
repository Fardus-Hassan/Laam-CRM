import {
  estimateLwpCutBdt,
  resolveLeaveAllocations,
  synthesizeAllocationsFromLegacy,
} from './leave-allocations.util';

describe('resolveLeaveAllocations', () => {
  const typesById = new Map([
    [
      'sick',
      { id: 'sick', code: 'sick', name: 'Sick', isPaid: true },
    ],
    [
      'casual',
      { id: 'casual', code: 'casual', name: 'Casual', isPaid: true },
    ],
    [
      'lwp',
      { id: 'lwp', code: 'lwp', name: 'Leave Without Pay', isPaid: false },
    ],
  ]);

  it('splits 5 days into 3 sick + 2 LWP', () => {
    const result = resolveLeaveAllocations({
      totalDays: 5,
      primaryLeaveTypeId: 'sick',
      typesById,
      allocations: [
        { leaveTypeId: 'sick', days: 3 },
        { leaveTypeId: 'lwp', days: 2 },
      ],
    });
    expect(result.withoutPayDays).toBe(2);
    expect(result.paidDays).toBe(3);
    expect(result.primaryLeaveTypeId).toBe('sick');
    expect(result.allocations).toHaveLength(2);
  });

  it('rejects when days do not sum to total', () => {
    expect(() =>
      resolveLeaveAllocations({
        totalDays: 5,
        primaryLeaveTypeId: 'sick',
        typesById,
        allocations: [
          { leaveTypeId: 'sick', days: 3 },
          { leaveTypeId: 'lwp', days: 1 },
        ],
      }),
    ).toThrow(/must equal leave total/);
  });

  it('defaults to a single primary allocation', () => {
    const result = resolveLeaveAllocations({
      totalDays: 2,
      primaryLeaveTypeId: 'casual',
      typesById,
    });
    expect(result.allocations).toEqual([
      expect.objectContaining({
        leaveTypeId: 'casual',
        days: 2,
        isPaid: true,
      }),
    ]);
    expect(result.withoutPayDays).toBe(0);
  });

  it('full LWP keeps unpaid primary', () => {
    const result = resolveLeaveAllocations({
      totalDays: 1,
      primaryLeaveTypeId: 'lwp',
      typesById,
      allocations: [{ leaveTypeId: 'lwp', days: 1 }],
    });
    expect(result.primaryLeaveTypeId).toBe('lwp');
    expect(result.withoutPayDays).toBe(1);
    expect(result.paidDays).toBe(0);
  });
});

describe('synthesizeAllocationsFromLegacy', () => {
  it('builds paid + LWP rows from withoutPayDays', () => {
    const rows = synthesizeAllocationsFromLegacy({
      totalDays: 5,
      leaveTypeId: 'sick',
      leaveTypeName: 'Sick',
      leaveTypeCode: 'sick',
      leaveTypeIsPaid: true,
      withoutPayDays: 2,
      lwpType: {
        id: 'lwp',
        code: 'lwp',
        name: 'Leave Without Pay',
        isPaid: false,
      },
    });
    expect(rows).toEqual([
      expect.objectContaining({ leaveTypeCode: 'sick', days: 3, isPaid: true }),
      expect.objectContaining({ leaveTypeCode: 'lwp', days: 2, isPaid: false }),
    ]);
  });
});

describe('estimateLwpCutBdt', () => {
  it('cuts from basic by default', () => {
    expect(
      estimateLwpCutBdt({
        unpaidDays: 2,
        basicBdt: 26000,
        allowancesBdt: 14000,
        expectedWorkingDays: 26,
        basis: 'basic',
      }),
    ).toBe(2000);
  });

  it('cuts from gross when configured', () => {
    expect(
      estimateLwpCutBdt({
        unpaidDays: 2,
        basicBdt: 26000,
        allowancesBdt: 14000,
        expectedWorkingDays: 26,
        basis: 'gross',
      }),
    ).toBe(3077);
  });
});
