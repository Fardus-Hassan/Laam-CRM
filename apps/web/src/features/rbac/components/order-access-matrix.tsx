'use client';

import * as React from 'react';
import type { OrderAccessAcl, OrderStatusConfig } from '@laam/types';
import { UNRESTRICTED_ORDER_ACCESS } from '@laam/types';

import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { orderStatusConfigApi } from '@/features/orders/api/order-status-config-api';
import { getOrderQueuePages } from '@/features/orders/data/order-status-store';

type OrderAccessMatrixProps = {
  value: OrderAccessAcl;
  onChange: (next: OrderAccessAcl) => void;
  className?: string;
  disabled?: boolean;
};

type AccessOption = { slug: string; label: string };

export function OrderAccessMatrix({
  value,
  onChange,
  className,
  disabled = false,
}: OrderAccessMatrixProps) {
  const [options, setOptions] = React.useState<AccessOption[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const statuses = await orderStatusConfigApi.list();
        if (cancelled) return;
        const statusOpts: AccessOption[] = (statuses as OrderStatusConfig[])
          .filter((s) => s.slug)
          .map((s) => ({ slug: s.slug, label: s.label || s.slug }));
        const queueOpts: AccessOption[] = getOrderQueuePages()
          .filter((q) => q.showInNav !== false && q.slug && q.slug !== 'more_statuses')
          .map((q) => ({ slug: q.slug, label: `${q.label || q.slug} (page)` }));
        const statusSlugs = new Set(statusOpts.map((o) => o.slug));
        setOptions(
          [...statusOpts, ...queueOpts.filter((q) => !statusSlugs.has(q.slug))].sort((a, b) =>
            a.label.localeCompare(b.label),
          ),
        );
      } catch {
        if (!cancelled) setOptions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const unrestricted = !value.restricted;
  const selected = new Set(value.restricted ? value.allowedSlugs : options.map((o) => o.slug));

  const emitRestricted = (slugs: string[]) => {
    const allSlugs = options.map((o) => o.slug);
    const unique = [...new Set(slugs)];
    if (allSlugs.length > 0 && unique.length >= allSlugs.length) {
      onChange({ ...UNRESTRICTED_ORDER_ACCESS });
      return;
    }
    onChange({ restricted: true, allowedSlugs: unique });
  };

  const toggleAll = (checked: boolean) => {
    if (checked) onChange({ ...UNRESTRICTED_ORDER_ACCESS });
    else onChange({ restricted: true, allowedSlugs: [] });
  };

  const toggle = (slug: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(slug);
    else next.delete(slug);
    emitRestricted([...next]);
  };

  return (
    <div className={cn('rounded-lg border border-border/70 p-4 space-y-3', className)}>
      <div>
        <p className="text-sm font-semibold">Order statuses & queues</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Tick which order statuses / queue pages this role can open. Still needs View orders.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <input
          id="order-access-all"
          type="checkbox"
          className="size-4 rounded border-border"
          checked={unrestricted || (options.length > 0 && selected.size === options.length)}
          ref={(el) => {
            if (el) {
              const some = selected.size > 0 && selected.size < options.length;
              el.indeterminate = !unrestricted && some;
            }
          }}
          disabled={disabled || loading}
          onChange={(e) => toggleAll(e.target.checked)}
        />
        <Label htmlFor="order-access-all" className="text-sm font-medium">
          All order statuses
        </Label>
      </div>

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading statuses…</p>
      ) : options.length === 0 ? (
        <p className="text-xs text-muted-foreground">No order statuses found for this org.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 max-h-64 overflow-y-auto pr-1">
          {options.map((opt) => (
            <li key={opt.slug} className="flex items-center gap-2">
              <input
                id={`order-access-${opt.slug}`}
                type="checkbox"
                className="size-4 rounded border-border"
                checked={selected.has(opt.slug)}
                disabled={disabled}
                onChange={(e) => toggle(opt.slug, e.target.checked)}
              />
              <Label htmlFor={`order-access-${opt.slug}`} className="text-sm font-normal">
                {opt.label}
                <span className="ml-1 text-[10px] text-muted-foreground">{opt.slug}</span>
              </Label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
