import {
  WOO_AUTO_SYNC_FIRST_LOOKBACK_MS,
  WOO_AUTO_SYNC_MAX_LOOKBACK_MS,
  WOO_AUTO_SYNC_MIN_LOOKBACK_MS,
  WOO_AUTO_SYNC_OVERLAP_MS,
  wooAutoSyncConfig,
  wooAutoSyncWindowStart,
} from './woo-auto-sync.util';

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
