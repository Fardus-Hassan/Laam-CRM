'use client';

import * as React from 'react';
import Link from 'next/link';
import type { RosterAssignment } from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AttendanceMonthPicker,
  currentYearMonth,
  formatHmAmPm,
  monthRange,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { rosterApi } from '@/features/roster/api/roster-api';
import { cn } from '@/lib/utils';

export function MyRosterPage() {
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [rows, setRows] = React.useState<RosterAssignment[]>([]);
  const [loading, setLoading] = React.useState(true);
  const { from, to } = monthRange(yearMonth);
  const today = todayInTimeZone();

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await rosterApi.myAssignments(from, to);
      setRows(data);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load my roster');
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <PageShell
      title="My roster"
      description="Your scheduled shifts for the selected month."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'My roster' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/dashboard/hr/roster">Team roster</Link>
            </Button>
          </div>
        </div>

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-base">Scheduled days</CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No roster assignments yet for this month. Ask HR to paint your
                shifts, or link your CRM user to an attendance employee.
              </p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {rows.map((r) => (
                  <li
                    key={r.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-2 px-3 py-2.5',
                      r.date === today && 'bg-primary/5',
                    )}
                  >
                    <div>
                      <div className="font-medium tabular-nums">{r.date}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.isOff
                          ? 'Off day'
                          : r.shiftTemplateName || 'Custom hours'}
                        {r.note ? ` · ${r.note}` : ''}
                      </div>
                    </div>
                    {r.isOff ? (
                      <Badge variant="secondary">Off</Badge>
                    ) : (
                      <Badge
                        variant="secondary"
                        className="gap-1.5"
                        style={{
                          borderColor: r.shiftColor || undefined,
                        }}
                      >
                        <span
                          className="size-2 rounded-full"
                          style={{
                            backgroundColor: r.shiftColor || '#64748b',
                          }}
                        />
                        {r.effectiveStartTime && r.effectiveEndTime
                          ? `${formatHmAmPm(r.effectiveStartTime)} – ${formatHmAmPm(r.effectiveEndTime)}`
                          : 'Duty'}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
