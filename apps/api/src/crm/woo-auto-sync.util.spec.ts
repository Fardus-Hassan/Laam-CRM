import {
  WOO_AUTO_SYNC_FIRST_LOOKBACK_MS,
  WOO_AUTO_SYNC_MAX_LOOKBACK_MS,
  WOO_AUTO_SYNC_MIN_LOOKBACK_MS,
  WOO_AUTO_SYNC_OVERLAP_MS,
  wooAutoSyncConfig,
  wooAutoSyncProgress,
  wooAutoSyncWindowStart,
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

describe('wooAutoSyncWindowStart', () => {
  const now = Date.UTC(2026, 8, 29, 12, 0, 0);

  it('looks back a full day for a store that never synced', () => {
    expect(wooAutoSyncWindowStart(null, now).getTime()).toBe(now - WOO_AUTO_SYNC_FIRST_LOOKBACK_MS);
  });

  it('never looks back less than the minimum window', () => {
    const last = new Date(now - 5 * 60_000);
    expect(wooAutoSyncWindowStart(last, now).getTime()).toBe(now - WOO_AUTO_SYNC_MIN_LOOKBACK_MS);
  });

  it('covers an outage since the last success, with overlap', () => {
    const last = new Date(now - 6 * 60 * 60_000);
    expect(wooAutoSyncWindowStart(last, now).getTime()).toBe(
      last.getTime() - WOO_AUTO_SYNC_OVERLAP_MS,
    );
  });

  it('caps very old gaps at the maximum window', () => {
    const last = new Date(now - 30 * 24 * 60 * 60_000);
    expect(wooAutoSyncWindowStart(last, now).getTime()).toBe(now - WOO_AUTO_SYNC_MAX_LOOKBACK_MS);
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
