'use client';

import * as React from 'react';
import type { CourierStatusMap, UpsertCourierStatusMapPayload } from '@laam/types';
import { toast } from 'sonner';

import { FormSelect } from '@/components/form/form-select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import {
  COURIER_DISPLAY_OPTIONS,
  replaceCourierStatusMap,
} from '@/features/orders/data/courier-status-nav-store';
import { useOrderStatusConfig } from '@/features/orders/hooks/use-order-status-config';
import {
  getOrderStatusSelectOptions,
  getStatusParentOptions,
} from '@/features/orders/lib/order-status-hierarchy';
import { cn } from '@/lib/utils';

type CourierStatusPlacementTableProps = {
  providerLabel: string;
  hint: string;
  rows: CourierStatusMap[];
  onChange: (rows: CourierStatusMap[]) => void;
  save: (payload: UpsertCourierStatusMapPayload) => Promise<CourierStatusMap>;
};

export function CourierStatusPlacementTable({
  providerLabel,
  hint,
  rows,
  onChange,
  save,
}: CourierStatusPlacementTableProps) {
  useOrderStatusConfig();
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const parents = getStatusParentOptions();
  const statuses = getOrderStatusSelectOptions();

  async function commit(row: CourierStatusMap, patch: Partial<CourierStatusMap>) {
    const next = { ...row, ...patch };
    const visible = next.displayMode !== 'filter_only';
    if (visible && !next.parentSlug) {
      toast.error('Choose a parent queue or status first');
      return;
    }
    setSavingId(row.id);
    try {
      const updated = await save({
        id: next.id,
        provider: next.provider,
        slug: next.slug,
        label: next.label,
        crmStatus: next.crmStatus,
        isTerminal: next.isTerminal,
        sortOrder: next.sortOrder,
        isActive: next.isActive,
        displayMode: next.displayMode,
        parentSlug: next.parentSlug ?? null,
      });
      onChange(rows.map((item) => (item.id === updated.id ? updated : item)));
      replaceCourierStatusMap(updated);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">{providerLabel} status placement</CardTitle>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
        <p className="text-xs text-muted-foreground">{hint}</p>
        <div className="max-h-[32rem] overflow-auto rounded-md border">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="sticky top-0 bg-muted/80 text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-2 font-medium">Courier status</th>
                <th className="px-2 py-2 font-medium">CRM status</th>
                <th className="px-2 py-2 font-medium">Show in</th>
                <th className="px-2 py-2 font-medium">Parent</th>
                <th className="px-2 py-2 font-medium">Active</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const busy = savingId === row.id;
                return (
                  <tr key={row.id} className="border-t align-top">
                    <td className="px-2 py-2">{row.label}</td>
                    <td className="px-2 py-2">
                      <FormSelect
                        value={row.crmStatus ?? ''}
                        disabled={busy}
                        placeholder="Don't change"
                        options={[
                          { value: '', label: "Don't change order status" },
                          ...statuses,
                        ]}
                        onChange={(crmStatus) =>
                          void commit(row, { crmStatus: crmStatus || null })
                        }
                      />
                    </td>
                    <td className="px-2 py-2">
                      <FormSelect
                        value={row.displayMode}
                        disabled={busy}
                        options={COURIER_DISPLAY_OPTIONS}
                        onChange={(displayMode) =>
                          void commit(row, {
                            displayMode: displayMode as CourierStatusMap['displayMode'],
                          })
                        }
                      />
                    </td>
                    <td className="px-2 py-2">
                      <FormSelect
                        value={row.parentSlug ?? ''}
                        disabled={busy}
                        placeholder="None"
                        options={[{ value: '', label: 'None' }, ...parents]}
                        onChange={(parentSlug) =>
                          void commit(row, { parentSlug: parentSlug || null })
                        }
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="checkbox"
                        className="mt-2 size-4"
                        checked={row.isActive}
                        disabled={busy}
                        onChange={() => void commit(row, { isActive: !row.isActive })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
