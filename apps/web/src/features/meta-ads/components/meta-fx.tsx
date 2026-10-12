'use client';

import * as React from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { MetaAdsMetricCell } from '@/features/meta-ads/components/meta-ads-metric-cell';
import { formatCurrency, formatUsd } from '@/lib/format';

type MetaCurrency = 'usd' | 'bdt';

const CURRENCY_KEY = 'laam-meta-currency';
let cachedRate: number | null | undefined;
let cachedCurrency: MetaCurrency = 'bdt';
const listeners = new Set<(rate: number | null) => void>();
const currencyListeners = new Set<(currency: MetaCurrency) => void>();

function publish(rate: number | null) {
  cachedRate = rate;
  listeners.forEach((listener) => listener(rate));
}

function publishCurrency(currency: MetaCurrency) {
  cachedCurrency = currency;
  window.localStorage.setItem(CURRENCY_KEY, currency);
  currencyListeners.forEach((listener) => listener(currency));
}

export function useMetaFx() {
  const [rate, setRate] = React.useState<number | null>(cachedRate ?? null);
  const [currency, setCurrencyState] = React.useState<MetaCurrency>(cachedCurrency);
  const [ready, setReady] = React.useState(cachedRate !== undefined);

  React.useEffect(() => {
    const listener = (next: number | null) => {
      setRate(next);
      setReady(true);
    };
    listeners.add(listener);
    if (cachedRate === undefined) {
      void metaAdsApi
        .getFx()
        .then((result) => publish(result.usdToBdt))
        .catch(() => publish(null));
    } else {
      listener(cachedRate);
    }
    return () => {
      listeners.delete(listener);
    };
  }, []);

  React.useEffect(() => {
    const listener = (next: MetaCurrency) => setCurrencyState(next);
    currencyListeners.add(listener);
    const stored = window.localStorage.getItem(CURRENCY_KEY);
    if (stored === 'usd' || stored === 'bdt') publishCurrency(stored);
    return () => {
      currencyListeners.delete(listener);
    };
  }, []);

  const save = React.useCallback(async (usdToBdt: number | null) => {
    const result = await metaAdsApi.saveFx(usdToBdt);
    publish(result.usdToBdt);
  }, []);

  const setCurrency = React.useCallback((next: MetaCurrency) => {
    publishCurrency(next);
  }, []);

  const savedRate = ready ? rate : null;
  const displayRate = currency === 'bdt' && savedRate != null && savedRate > 0 ? savedRate : null;

  return { rate: savedRate, displayRate, currency, setCurrency, ready, save };
}

export function metaMoney(usd: number, rate: number | null): { value: number; currency: 'usd' | 'bdt' } {
  if (rate == null || rate <= 0) return { value: usd, currency: 'usd' };
  return { value: Math.round(usd * rate * 100) / 100, currency: 'bdt' };
}

export function MetaUsdText({ value }: { value: number }) {
  const { displayRate } = useMetaFx();
  const money = metaMoney(value, displayRate);
  return <>{money.currency === 'bdt' ? formatCurrency(money.value) : formatUsd(money.value)}</>;
}

export function MetaUsdAmount({
  value,
  compare,
  change,
  lowerIsBetter = false,
}: {
  value: number;
  compare: number;
  change: number | null;
  lowerIsBetter?: boolean;
}) {
  const { displayRate } = useMetaFx();
  const current = metaMoney(value, displayRate);
  const previous = metaMoney(compare, displayRate);
  return (
    <MetaAdsMetricCell
      money
      currency={current.currency}
      lowerIsBetter={lowerIsBetter}
      value={current.value}
      compare={previous.value}
      change={change}
    />
  );
}

/** Real-sales ROAS mixes taka order amount with dollar spend until a rate is set. */
export function MetaRealSalesRoas({
  roas,
  compareRoas,
  change,
}: {
  roas: number;
  compareRoas: number;
  change: number | null;
}) {
  const { rate } = useMetaFx();
  const value = rate ? roas / rate : roas;
  const compare = rate ? compareRoas / rate : compareRoas;
  return (
    <MetaAdsMetricCell
      value={Number(value.toFixed(2))}
      compare={Number(compare.toFixed(2))}
      change={change}
    />
  );
}

function CurrencyToggle() {
  const { rate, currency, setCurrency } = useMetaFx();

  function choose(next: MetaCurrency) {
    if (next === 'bdt' && (rate == null || rate <= 0)) {
      toast.error('Set $1 in taka first.');
      return;
    }
    setCurrency(next);
  }

  return (
    <div className="flex rounded-md border p-0.5">
      <Button
        type="button"
        size="sm"
        variant={currency === 'bdt' ? 'default' : 'ghost'}
        className="h-7 px-2"
        onClick={() => choose('bdt')}
      >
        ৳
      </Button>
      <Button
        type="button"
        size="sm"
        variant={currency === 'usd' ? 'default' : 'ghost'}
        className="h-7 px-2"
        onClick={() => choose('usd')}
      >
        $
      </Button>
    </div>
  );
}

export function MetaUsdRateField({ canEdit }: { canEdit: boolean }) {
  const { rate, save } = useMetaFx();
  const [draft, setDraft] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setDraft(rate == null ? '' : String(rate));
  }, [rate]);

  async function commit() {
    if (!canEdit || saving) return;
    const trimmed = draft.trim();
    const next = trimmed === '' ? null : Number(trimmed);
    if (trimmed !== '' && (!Number.isFinite(next) || (next ?? 0) <= 0)) {
      toast.error('Enter how many taka equal $1.');
      setDraft(rate == null ? '' : String(rate));
      return;
    }
    if (next === rate) return;
    setSaving(true);
    try {
      await save(next);
      toast.success(next == null ? 'Dollar amounts stay in dollars.' : `$1 = ${next} ৳`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the dollar rate');
      setDraft(rate == null ? '' : String(rate));
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) {
    return (
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <CurrencyToggle />
        {rate == null ? 'Dollar rate not set' : `$1 = ${rate} ৳`}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <CurrencyToggle />
      <label className="flex items-center gap-1.5">
        <span className="shrink-0">$1 =</span>
        <Input
          inputMode="decimal"
          value={draft}
          disabled={saving}
          placeholder="Taka"
          aria-label="Taka per one US dollar"
          className="h-8 w-24"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void commit();
            }
          }}
        />
        <span>৳</span>
      </label>
    </div>
  );
}
