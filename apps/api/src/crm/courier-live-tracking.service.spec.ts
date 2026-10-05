import {
  carrybeeTrackingUrl,
  mapCarrybeeTracking,
  mapPathaoTracking,
  pathaoTrackingUrl,
  toLocalBdPhone,
} from './courier-live-tracking.service';

describe('courier live tracking mappers', () => {
  it('normalizes BD phones to 11-digit local form', () => {
    expect(toLocalBdPhone('+880 1713-931700')).toBe('01713931700');
    expect(toLocalBdPhone('1713931700')).toBe('01713931700');
    expect(toLocalBdPhone('01713931700')).toBe('01713931700');
  });

  it('builds courier tracking page links', () => {
    expect(pathaoTrackingUrl('DL1', '01700000000')).toBe(
      'https://merchant.pathao.com/tracking?consignment_id=DL1&phone=01700000000',
    );
    expect(carrybeeTrackingUrl('F1')).toBe(
      'https://merchant.carrybee.com/order-track/F1',
    );
  });

  it('maps Pathao public tracking log + grouped steps', () => {
    const result = mapPathaoTracking(
      {
        order: {
          consignment: 'DL1',
          collectable_amount: 1580,
          collected_amount: 0,
          transfer_status: 'In-Transit',
          estimated_date: 'Oct 7-8, 2026',
          recipient_name: 'Nurul',
          recipient_phone: '01713931700',
          recipient_address: 'Naogaon',
          created_at: 'Oct 4, 2026 10:04 PM',
        },
        state: { name: 'In-Transit' },
        log: [
          {
            desc: 'Pickup requested.',
            created_at: 'Oct 4, 2026 10:04 PM',
            notes: '',
            grouped_status: ['Accepted'],
          },
          {
            desc: 'Received at hub.',
            created_at: 'Oct 5, 2026 12:06 AM',
            notes: 'rider ok',
            grouped_status: ['Picked'],
          },
          {
            desc: 'Dispatched.',
            created_at: 'Oct 5, 2026 12:45 AM',
            notes: '',
            grouped_status: ['In-Transit'],
          },
        ],
      },
      'DL1',
      '01713931700',
    );

    expect(result.currentStatus).toBe('In-Transit');
    expect(result.collectableAmount).toBe(1580);
    expect(result.collectedAmount).toBe(0);
    expect(result.events).toHaveLength(3);
    expect(result.events[1]).toEqual({
      at: 'Oct 5, 2026 12:06 AM',
      description: 'Received at hub.',
      note: 'rider ok',
    });
    expect(result.steps.map((s) => s.done)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(result.steps[1]?.at).toBe('Oct 5, 2026 12:06 AM');
  });

  it('maps Carrybee tracking, derives delivery charge and never leaks delivery OTP', () => {
    const result = mapCarrybeeTracking(
      {
        order: {
          consignment_id: 'F1',
          receiver_name: 'mamun',
          receiver_address: 'Uttara',
          delivery_fee: '7000',
          cod_fee: 0,
          total_fee: 48,
          weight: 1000,
          quantity: 1,
          collectable_amount: '1420',
          current_status: 'Assigned for delivery',
          estimated_date: 'Oct 7-8, 2026',
          delivery_otp: '1992',
        },
        agent: { name: 'MD.POLASH KHAN', phone: '8801622064984' },
        states: [
          {
            plain_text: 'Created',
            status: 1,
            happened_at: 'Oct 04, 2026 09:21 PM',
          },
          { plain_text: 'Delivered', status: 0 },
        ],
        logs: [
          {
            title: 'Your order has been created',
            date_time_tz: '2026-10-04T21:21:21+06:00',
          },
        ],
      },
      'F1',
      { collectedAmount: 0, attempt: 1 },
    );

    expect(result.charges).toEqual({ total: 48, cod: 0, delivery: 48 });
    expect(result.collectableAmount).toBe(1420);
    expect(result.attempt).toBe(1);
    expect(result.deliveryAgent).toEqual({
      name: 'MD.POLASH KHAN',
      phone: '8801622064984',
    });
    expect(result.steps).toEqual([
      { label: 'Created', done: true, at: 'Oct 04, 2026 09:21 PM' },
      { label: 'Delivered', done: false, at: undefined },
    ]);
    expect(JSON.stringify(result)).not.toContain('1992');
  });
});
