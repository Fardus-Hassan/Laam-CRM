import {
  addCalendarDays,
  dhakaDayStartUtc,
  dhakaStamp,
  followupEntryWindow,
  followupShouldSend,
  smsFollowupEnabled,
} from './sms-followup.util';

describe('sms follow-up schedule', () => {
  it('reads Bangladesh calendar time', () => {
    // 2026-10-24 04:30 UTC = 10:30 in Dhaka
    const stamp = dhakaStamp(new Date('2026-10-24T04:30:00.000Z'));
    expect(stamp).toEqual({ date: '2026-10-24', hour: 10 });
  });

  it('rolls the date at Dhaka midnight', () => {
    // 2026-10-23 18:30 UTC = 2026-10-24 00:30 in Dhaka
    const stamp = dhakaStamp(new Date('2026-10-23T18:30:00.000Z'));
    expect(stamp.date).toBe('2026-10-24');
    expect(stamp.hour).toBe(0);
  });

  it('adds calendar days across a month boundary', () => {
    expect(addCalendarDays('2026-10-24', 15)).toBe('2026-11-08');
    expect(addCalendarDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('starts a Dhaka day at 18:00 UTC the previous day', () => {
    expect(dhakaDayStartUtc('2026-10-24').toISOString()).toBe('2026-10-23T18:00:00.000Z');
  });

  it('waits until the send hour on the due day', () => {
    const entered = new Date('2026-10-09T04:00:00.000Z'); // 10:00 Dhaka, due +15 = Oct 24
    const before = new Date('2026-10-23T20:00:00.000Z'); // Oct 24 02:00 Dhaka
    const atHour = new Date('2026-10-24T04:00:00.000Z'); // Oct 24 10:00 Dhaka
    expect(
      followupShouldSend({ statusEnteredAt: entered, daysAfter: 15, sendHour: 10, now: before }),
    ).toBe(false);
    expect(
      followupShouldSend({ statusEnteredAt: entered, daysAfter: 15, sendHour: 10, now: atHour }),
    ).toBe(true);
  });

  it('sends a missed hour the next day, then stops', () => {
    const entered = new Date('2026-10-09T04:00:00.000Z');
    const nextDay = new Date('2026-10-24T20:00:00.000Z'); // Oct 25 02:00 Dhaka
    const twoDays = new Date('2026-10-25T20:00:00.000Z'); // Oct 26 02:00 Dhaka
    expect(
      followupShouldSend({ statusEnteredAt: entered, daysAfter: 15, sendHour: 10, now: nextDay }),
    ).toBe(true);
    expect(
      followupShouldSend({ statusEnteredAt: entered, daysAfter: 15, sendHour: 10, now: twoDays }),
    ).toBe(false);
  });

  it('limits the database window to the due day and one catch-up day', () => {
    const now = new Date('2026-10-24T04:00:00.000Z');
    const window = followupEntryWindow(now, 15);
    expect(window.start.toISOString()).toBe(dhakaDayStartUtc('2026-10-08').toISOString());
    expect(window.end.toISOString()).toBe(dhakaDayStartUtc('2026-10-10').toISOString());
  });

  it('stays off under jest and when the flag is false', () => {
    expect(smsFollowupEnabled({ NODE_ENV: 'test' })).toBe(false);
    expect(smsFollowupEnabled({ NODE_ENV: 'production', LAAM_SMS_FOLLOWUP: '0' })).toBe(false);
    expect(smsFollowupEnabled({ NODE_ENV: 'production' })).toBe(true);
  });
});
