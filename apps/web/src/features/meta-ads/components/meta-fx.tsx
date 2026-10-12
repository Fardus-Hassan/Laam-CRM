'use client';

import * as React from 'react';
import { toast } from 'sonner';

import { Input } from '@/components/ui/input';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { MetaAdsMetricCell } from '@/features/meta-ads/components/meta-ads-metric-cell';
import { formatCurrency, formatUsd } from '@/lib/format';

let cachedRate: number | null | undefined;
const listeners = new Set<(rate: number | null) => void>();

function publish(rate: number | null) {
  cachedRate = rate;
  listeners.forEach((listener) => listener(rate));
}

export function useMetaFx() {
  const [rate, setRate] = React.useState<number | null>(cachedRate ?? null);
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

  const save = React.useCallback(async (usdToBdt: number | null) => {
    const result = await metaAdsApi.saveFx(usdToBdt);
    publish(result.usdToBdt);
  }, []);

  return { rate: ready ? rate : null, ready, save };
}

export function metaMoney(usd: number, rate: number | null): { value: number; currency: 'usd' | 'bdt' } {
  if (rate == null || rate <= 0) return { value: usd, currency: 'usd' };
  return { value: Math.round(usd * rate * 100) / 100, currency: 'bdt' };
}

export function MetaUsdText({ value }: { value: number }) {
  const { rate } = useMetaFx();
  const money = metaMoney(value, rate);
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
  const { rate } = useMetaFx();
  const current = metaMoney(value, rate);
  const previous = metaMoney(compare, rate);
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
      <span className="text-xs text-muted-foreground">
        {rate == null ? 'Dollar rate not set' : `$1 = ${rate} ৳`}
      </span>
    );
  }

  return (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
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
  );
}
