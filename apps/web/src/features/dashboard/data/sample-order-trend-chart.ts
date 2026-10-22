import type { OrderTrendChart } from '@laam/types';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function labelFor(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function sampleOrderTrendChart(storeIds: string[]): OrderTrendChart {
  const end = new Date();
  const endIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
  }).format(end);
  const counts = [18, 22, 19, 31, 28, 24, 16, 21, 35, 29, 26, 33, 38, 27];
  const factor = storeIds.length ? 0.4 + (storeIds.join('').length % 5) * 0.1 : 1;
  const points = counts.map((count, index) => {
    const day = addDays(endIso, index - (counts.length - 1));
    const orders = Math.max(1, Math.round(count * factor));
    const submitted = Math.max(0, Math.round(orders * 0.7));
    return {
      from: day,
      to: day,
      label: labelFor(day),
      orders,
      amount: orders * 4200,
      submitted,
    };
  });
  return {
    sample: true,
    grain: 'day',
    total: points.reduce((sum, row) => sum + row.orders, 0),
    amount: points.reduce((sum, row) => sum + row.amount, 0),
    submitted: points.reduce((sum, row) => sum + row.submitted, 0),
    points,
  };
}
