'use client';

import * as React from 'react';
import type { PayrollActivity, PayrollActivityEntityType } from '@laam/types';
import { toast } from 'sonner';

import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LeaveEmptyState } from '@/features/leave/components/leave-ui';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 30;

const ENTITY_OPTIONS: Array<{ value: PayrollActivityEntityType | ''; label: string }> = [
  { value: '', label: 'Everything' },
  { value: 'period', label: 'Payroll runs' },
  { value: 'pay_item_entry', label: 'Monthly amounts' },
  { value: 'loan', label: 'Loans' },
  { value: 'employee', label: 'Salary accounts' },
  { value: 'settings', label: 'Rules' },
  { value: 'pay_item_type', label: 'Earning / deduction items' },
];

const ENTITY_TONE: Record<PayrollActivityEntityType, string> = {
  period: 'bg-sky-500',
  pay_item_entry: 'bg-violet-500',
  loan: 'bg-amber-500',
  employee: 'bg-rose-500',
  settings: 'bg-slate-500',
  pay_item_type: 'bg-teal-500',
};

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** Who changed what in payroll, newest first. Read-only. */
export function PayrollActivityCard() {
  const [entityType, setEntityType] = React.useState<PayrollActivityEntityType | ''>('');
  const [items, setItems] = React.useState<PayrollActivity[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(
    async (nextPage: number) => {
      setLoading(true);
      try {
        const res = await payrollApi.listActivities({
          entityType: entityType || undefined,
          page: nextPage,
          pageSize: PAGE_SIZE,
        });
        setItems((prev) => (nextPage === 1 ? res.items : [...prev, ...res.items]));
        setTotal(res.total);
        setPage(nextPage);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not load activity');
      } finally {
        setLoading(false);
      }
    },
    [entityType],
  );

  React.useEffect(() => {
    void load(1);
  }, [load]);

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm">Activity log</CardTitle>
          <FormSelect
            value={entityType}
            onChange={(v) => setEntityType(v as PayrollActivityEntityType | '')}
            options={ENTITY_OPTIONS}
            className="w-52"
          />
        </div>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
        {!loading && items.length === 0 ? (
          <LeaveEmptyState
            title="No activity yet"
            description="Rule changes, amounts, approvals, loans and downloads are recorded here."
          />
        ) : (
          <ol className="space-y-0">
            {items.map((a) => (
              <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
                <span
                  className={cn(
                    'mt-1.5 size-2 shrink-0 rounded-full',
                    ENTITY_TONE[a.entityType],
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{a.label}</p>
                  {a.description ? (
                    <p className="mt-0.5 whitespace-pre-line break-words text-xs text-muted-foreground">
                      {a.description}
                    </p>
                  ) : null}
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {a.actorName ?? 'System'} · {when(a.createdAt)}
                    {a.yearMonth ? ` · ${a.yearMonth}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
        {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
        {!loading && items.length < total ? (
          <Button size="sm" variant="outline" onClick={() => void load(page + 1)}>
            Show more ({total - items.length} left)
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
