'use client';

import * as React from 'react';
import type { AttendancePunch } from '@laam/types';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAttendanceDateTime } from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

/** Recent MANUAL punches with undo (soft-delete) for HR. */
export function HrManualPunchesCard({
  punches,
  deletingId,
  onDelete,
}: {
  punches: AttendancePunch[];
  deletingId: string | null;
  onDelete: (id: string) => void | Promise<void>;
}) {
  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">Recent manual punches</CardTitle>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS)}>
        <p className="mb-3 text-xs text-muted-foreground">
          Undo a wrong correction here. Device punches are never removed.
        </p>
        {!punches.length ? (
          <p className="text-sm text-muted-foreground">
            No manual punches yet. Use Add punch or approve a correction request.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 pr-2 font-medium">When</th>
                  <th className="py-2 pr-2 font-medium">PIN</th>
                  <th className="py-2 pr-2 font-medium">Employee</th>
                  <th className="py-2 pr-2 font-medium">Source</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {punches.map((punch) => (
                  <tr key={punch.id} className="border-b border-border/60">
                    <td className="py-2 pr-2">
                      {formatAttendanceDateTime(punch.punchedAt)}
                    </td>
                    <td className="py-2 pr-2 font-mono">{punch.devicePin}</td>
                    <td className="py-2 pr-2">{punch.employeeName ?? '—'}</td>
                    <td className="py-2 pr-2">
                      <Badge variant="secondary" className="text-[10px]">
                        Manual
                      </Badge>
                    </td>
                    <td className="py-2">
                      <Can permission={['attendance.manage', 'settings.manage']}>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={deletingId === punch.id}
                          onClick={() => void onDelete(punch.id)}
                          aria-label="Undo manual punch"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </Can>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export async function deleteManualPunchSafe(id: string): Promise<boolean> {
  try {
    await attendanceApi.deletePunch(id);
    toast.success('Manual punch undone');
    return true;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Undo failed');
    return false;
  }
}
