import { shouldRestockOnStatusChange } from './orders.service';

const restock = (
  prev: string,
  next: string,
  courierBooked: boolean,
  stockDeducted = true,
) => shouldRestockOnStatusChange({ prev, next, stockDeducted, courierBooked });

describe('shouldRestockOnStatusChange', () => {
  it('keeps stock deducted while a booked parcel is on hold, failed or returning', () => {
    expect(restock('in_courier', 'hold', true)).toBe(false);
    expect(restock('in_courier', 'hold_followup', true)).toBe(false);
    expect(restock('in_courier', 'rts_carrybee', true)).toBe(false);
  });

  it('restocks a booked parcel only when returned, cancelled or sent back to pending', () => {
    expect(restock('in_courier', 'returned', true)).toBe(true);
    expect(restock('rts_carrybee', 'returned', true)).toBe(true);
    expect(restock('hold', 'cancelled', true)).toBe(true);
    expect(restock('in_courier', 'pending', true)).toBe(true);
  });

  it('still restocks an unbooked confirmed order put on hold (legacy confirm-time cut)', () => {
    expect(restock('confirmed', 'hold', false)).toBe(true);
  });

  it('does nothing on confirm→hold when stock was never cut', () => {
    expect(restock('confirmed', 'hold', false, false)).toBe(false);
  });

  it('never restocks delivered / completed or without a prior stock cut', () => {
    expect(restock('in_courier', 'delivered', true)).toBe(false);
    expect(restock('delivered', 'completed', true)).toBe(false);
    expect(restock('in_courier', 'returned', true, false)).toBe(false);
  });
});
