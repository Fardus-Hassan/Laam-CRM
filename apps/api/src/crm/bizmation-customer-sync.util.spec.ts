import {
  mergeCustomerTags,
  parseBizStatus,
  parseBizTags,
  readBizCustomer,
  statusSlug,
} from './bizmation-customer-sync.util';

describe('bizmation customer sync parsing', () => {
  it('reads status and tags from a Bizmation customer row', () => {
    const hit = readBizCustomer({
      mobile: '8801712345678',
      status: { name: 'VIP' },
      tags: ['Repeat', { label: 'Dhaka' }, 'Repeat'],
    });
    expect(hit).toEqual({
      phone: '01712345678',
      status: 'VIP',
      tags: ['Repeat', 'Dhaka'],
    });
  });

  it('keeps an existing tag and adds the Bizmation tag', () => {
    expect(mergeCustomerTags(['Loyal'], ['loyal', 'New'])).toEqual(['Loyal', 'New']);
  });

  it('builds a stable slug for a Bangla status label', () => {
    expect(statusSlug('নিয়মিত')).toMatch(/^biz_/);
    expect(parseBizStatus('  Regular  ')).toBe('Regular');
    expect(parseBizTags('VIP, Repeat')).toEqual(['VIP', 'Repeat']);
  });
});
