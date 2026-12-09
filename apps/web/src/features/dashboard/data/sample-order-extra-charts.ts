import type {
  IncompleteReport,
  OrderAgingChart,
  OrderCodChart,
  OrderCourierOutcome,
  OrderHoldChart,
  OrderRepeatChart,
  OrderStatusChart,
  OrderTopProducts,
  OrderUnassignedChart,
  OrderBookFailChart,
} from '@laam/types';

function scale(chart: OrderStatusChart, storeIds: string[]): OrderStatusChart {
  if (!storeIds.length) return chart;
  const factor = 0.4 + (storeIds.join('').length % 5) * 0.1;
  const rows = chart.rows
    .map((row) => ({
      ...row,
      count: Math.max(1, Math.round(row.count * factor)),
      amount: Math.round(row.amount * factor),
    }))
    .filter((row) => row.count > 0);
  return {
    sample: true,
    total: rows.reduce((sum, row) => sum + row.count, 0),
    amount: rows.reduce((sum, row) => sum + row.amount, 0),
    rows,
  };
}

export function sampleOrderCourierChart(storeIds: string[]): OrderStatusChart {
  return scale(
    {
      sample: true,
      total: 186,
      amount: 842_500,
      rows: [
        { slug: 'pathao', label: 'Pathao', color: '#3B82F6', count: 82, amount: 378_000 },
        { slug: 'carrybee', label: 'Carrybee', color: '#8CC63F', count: 61, amount: 281_000 },
        { slug: 'unbooked', label: 'Not booked', color: '#94A3B8', count: 43, amount: 183_500 },
      ],
    },
    storeIds,
  );
}

export function sampleOrderPaymentChart(storeIds: string[]): OrderStatusChart {
  return scale(
    {
      sample: true,
      total: 186,
      amount: 842_500,
      rows: [
        { slug: 'cod', label: 'COD', color: '#FFD700', count: 118, amount: 534_000 },
        { slug: 'paid', label: 'Paid', color: '#127A3B', count: 44, amount: 220_000 },
        { slug: 'partial', label: 'Partial', color: '#3B82F6', count: 16, amount: 64_000 },
        { slug: 'refunded', label: 'Refunded', color: '#EF4444', count: 8, amount: 24_500 },
      ],
    },
    storeIds,
  );
}

export function sampleOrderOutcomeChart(storeIds: string[]): OrderStatusChart {
  return scale(
    {
      sample: true,
      total: 186,
      amount: 842_500,
      rows: [
        { slug: 'other', label: 'Other', color: '#127A3B', count: 142, amount: 678_000 },
        { slug: 'cancelled', label: 'Cancelled', color: '#94A3B8', count: 28, amount: 98_000 },
        { slug: 'returned', label: 'Returned', color: '#EF4444', count: 16, amount: 66_500 },
      ],
    },
    storeIds,
  );
}

export function sampleOrderAgentChart(storeIds: string[]): OrderStatusChart {
  return scale(
    {
      sample: true,
      total: 186,
      amount: 842_500,
      rows: [
        { slug: 'Sakib Ahmed', label: 'Sakib Ahmed', color: '#127A3B', count: 42, amount: 198_000 },
        { slug: 'Nusrat Jahan', label: 'Nusrat Jahan', color: '#127A3B', count: 36, amount: 164_000 },
        { slug: 'Rafiul Islam', label: 'Rafiul Islam', color: '#127A3B', count: 29, amount: 132_000 },
        { slug: 'Tamanna Akter', label: 'Tamanna Akter', color: '#127A3B', count: 24, amount: 108_000 },
        { slug: '__unassigned__', label: 'Unassigned', color: '#94A3B8', count: 18, amount: 72_000 },
        { slug: 'Hasan Mahmud', label: 'Hasan Mahmud', color: '#127A3B', count: 16, amount: 68_500 },
      ],
    },
    storeIds,
  );
}

export function sampleOrderAgingChart(): OrderAgingChart {
  return {
    sample: true,
    open: 94,
    stuck: 31,
    buckets: [
      { slug: 'fresh', label: 'Under 24h', hoursMin: 0, hoursMax: 24, count: 41 },
      { slug: 'd1', label: '1–2 days', hoursMin: 24, hoursMax: 48, count: 22 },
      { slug: 'd2', label: '2–3 days', hoursMin: 48, hoursMax: 72, count: 18 },
      { slug: 'd3', label: '3+ days', hoursMin: 72, hoursMax: null, count: 13 },
    ],
    rows: [
      { slug: 'pending', label: 'Pending', color: '#C4A000', count: 28, stuckCount: 12, avgIdleHours: 54 },
      { slug: 'no_response', label: 'No Response', color: '#94A3B8', count: 16, stuckCount: 9, avgIdleHours: 71 },
      { slug: 'confirmed', label: 'Confirmed', color: '#3B82F6', count: 22, stuckCount: 6, avgIdleHours: 39 },
      { slug: 'processing', label: 'Processing', color: '#8B5CF6', count: 14, stuckCount: 4, avgIdleHours: 33 },
    ],
  };
}

export function sampleOrderHoldChart(): OrderHoldChart {
  return {
    sample: true,
    total: 24,
    amount: 108_000,
    due: 7,
    rows: [
      { slug: 'hold', label: 'On hold', color: '#C4A000', count: 14, amount: 62_000 },
      { slug: 'hold_followup', label: 'Hold follow-up', color: '#C4A000', count: 7, amount: 31_000 },
      { slug: 'courier_hold', label: 'Courier hold', color: '#C4A000', count: 3, amount: 15_000 },
    ],
  };
}

export function sampleTopProducts(): OrderTopProducts {
  return {
    sample: true,
    quantity: 312,
    amount: 842_500,
    rows: [
      { slug: 'p1', productId: 'p1', name: 'Vitamin C serum', quantity: 86, amount: 258_000 },
      { slug: 'p2', productId: 'p2', name: 'Hair oil 200ml', quantity: 64, amount: 192_000 },
      { slug: 'p3', productId: 'p3', name: 'Face wash', quantity: 51, amount: 102_000 },
      { slug: 'p4', productId: 'p4', name: 'Sunscreen SPF50', quantity: 38, amount: 114_000 },
      { slug: 'p5', productId: 'p5', name: 'Night cream', quantity: 29, amount: 87_000 },
      { slug: 'p6', productId: null, name: 'Combo pack', quantity: 22, amount: 66_000 },
    ],
  };
}

export function sampleUnbookedAging(): OrderAgingChart {
  return {
    sample: true,
    open: 43,
    stuck: 19,
    buckets: [
      { slug: 'fresh', label: 'Under 24h', hoursMin: 0, hoursMax: 24, count: 14 },
      { slug: 'd1', label: '1–2 days', hoursMin: 24, hoursMax: 48, count: 10 },
      { slug: 'd2', label: '2–3 days', hoursMin: 48, hoursMax: 72, count: 11 },
      { slug: 'd3', label: '3+ days', hoursMin: 72, hoursMax: null, count: 8 },
    ],
    rows: [],
  };
}

export function sampleCodChart(): OrderCodChart {
  return {
    sample: true,
    count: 118,
    amount: 534_000,
    periodAmount: 842_500,
    sharePercent: 63.4,
  };
}

export function sampleRepeatChart(): OrderRepeatChart {
  return {
    sample: true,
    newCount: 74,
    newAmount: 312_000,
    repeatCount: 112,
    repeatAmount: 530_500,
  };
}

export function sampleCourierOutcome(): OrderCourierOutcome {
  return {
    sample: true,
    rows: [
      {
        slug: 'pathao',
        label: 'Pathao',
        booked: 82,
        success: 61,
        returned: 11,
        cancelled: 6,
        successPercent: 74.4,
        returnPercent: 13.4,
        cancelPercent: 7.3,
      },
      {
        slug: 'carrybee',
        label: 'Carrybee',
        booked: 61,
        success: 44,
        returned: 9,
        cancelled: 4,
        successPercent: 72.1,
        returnPercent: 14.8,
        cancelPercent: 6.6,
      },
    ],
  };
}

export function sampleUnassignedChart(): OrderUnassignedChart {
  return {
    sample: true,
    count: 18,
    amount: 72_000,
    sharePercent: 9.7,
  };
}

export function sampleBookFailChart(): OrderBookFailChart {
  return {
    sample: true,
    count: 11,
    amount: 48_600,
    latestError: 'Pathao: store credentials not ready',
    rows: [
      { slug: 'pathao', label: 'Pathao', count: 7 },
      { slug: 'carrybee', label: 'Carrybee', count: 4 },
    ],
  };
}

export function sampleIncompleteReport(): IncompleteReport {
  return {
    from: '2026-10-01',
    to: '2026-10-15',
    total: 86,
    recovered: 19,
    selfCompleted: 11,
    stillIncomplete: 42,
    cancelled: 8,
    deleted: 6,
    recoveryRate: 22.09,
    selfRate: 12.79,
    conversionRate: 34.88,
    notConverted: 50,
    notConvertedRate: 58.14,
    byReason: [
      { reason: 'abandoned', total: 34, recovered: 8, selfCompleted: 4, stillIncomplete: 18 },
      { reason: 'checkout_in_progress', total: 22, recovered: 5, selfCompleted: 6, stillIncomplete: 11 },
      { reason: 'pending_payment', total: 14, recovered: 4, selfCompleted: 1, stillIncomplete: 7 },
      { reason: 'repeat_order', total: 9, recovered: 1, selfCompleted: 0, stillIncomplete: 4 },
    ],
  };
}
