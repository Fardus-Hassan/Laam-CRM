import {
  WOO_FAST_SYNC_LOOKBACK_MS,
  WOO_SYNC_LOOKBACK_MS,
  wooAutoSyncConfig,
  wooAutoSyncProgress,
  wooFastWindowStart,
  wooReconcileHourStart,
  wooReconcileWindowStart,
} from './woo-auto-sync.util';
import { wooModifiedGmt } from './incomplete-orders.service';

describe('wooAutoSyncProgress', () => {
  const startedAt = new Date('2026-10-07T06:00:00Z');
  const previous = new Date('2026-10-07T05:00:00Z');

  it('advances to the run start when nothing was cut off', () => {
    expect(wooAutoSyncProgress({ startedAt, previous, truncated: false })).toBe(startedAt);
  });

  it('resumes from the cursor when the page cap was hit', () => {
    const resumeFrom = new Date('2026-10-07T05:20:00Z');
    expect(
      wooAutoSyncProgress({ startedAt, previous, truncated: true, resumeFrom }),
    ).toBe(resumeFrom);
  });

  it('never stalls on a cursor that did not move forward', () => {
    const resumeFrom = new Date('2026-10-07T04:55:00Z');
    expect(
      wooAutoSyncProgress({ startedAt, previous, truncated: true, resumeFrom }),
    ).toBe(startedAt);
  });

  it('falls back to the run start without a cursor', () => {
    expect(wooAutoSyncProgress({ startedAt, previous, truncated: true })).toBe(startedAt);
  });
});

describe('wooModifiedGmt', () => {
  it('reads Woo GMT timestamps without a zone as UTC', () => {
    expect(wooModifiedGmt({ date_modified_gmt: '2026-10-07T05:00:00' })?.toISOString()).toBe(
      '2026-10-07T05:00:00.000Z',
    );
  });

  it('ignores missing or invalid values', () => {
    expect(wooModifiedGmt({})).toBeUndefined();
    expect(wooModifiedGmt({ date_modified_gmt: 'nope' })).toBeUndefined();
    expect(wooModifiedGmt(null)).toBeUndefined();
  });
});

describe('woo sync windows', () => {
  const now = Date.UTC(2026, 8, 29, 12, 0, 0);

  it('quick pull covers the last 2 hours so one miss is retried', () => {
    expect(wooFastWindowStart(now).getTime()).toBe(now - WOO_FAST_SYNC_LOOKBACK_MS);
  });

  it('reconcile covers the same 3 days as the manual button', () => {
    expect(wooReconcileWindowStart(now).getTime()).toBe(now - WOO_SYNC_LOOKBACK_MS);
  });

  it('treats the first success of each hour as the reconcile slot', () => {
    const hour = Date.UTC(2026, 8, 29, 12, 0, 0);
    expect(wooReconcileHourStart(hour).getTime()).toBe(hour);
    expect(wooReconcileHourStart(hour + 59 * 60_000).getTime()).toBe(hour);
  });
});

describe('wooAutoSyncConfig', () => {
  it('defaults to every 5 minutes, on outside tests', () => {
    expect(wooAutoSyncConfig({ NODE_ENV: 'production' })).toEqual({
      enabled: true,
      intervalMinutes: 5,
    });
  });

  it('can be disabled and clamps the interval', () => {
    expect(wooAutoSyncConfig({ LAAM_WOO_AUTO_SYNC: 'false' }).enabled).toBe(false);
    expect(wooAutoSyncConfig({ LAAM_WOO_AUTO_SYNC_MINUTES: '1' }).intervalMinutes).toBe(2);
    expect(wooAutoSyncConfig({ LAAM_WOO_AUTO_SYNC_MINUTES: '500' }).intervalMinutes).toBe(60);
  });

  it('is off under jest', () => {
    expect(wooAutoSyncConfig({ NODE_ENV: 'test' }).enabled).toBe(false);
  });
});
