'use client';

import * as React from 'react';
import type { OrderListItem } from '@laam/types';
import { Users } from 'lucide-react';

import {
  DataTableCopyableText,
  DataTableEmptyValue,
  DataTableEmployeeCell,
} from '@/components/data-table/cells';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const ROLE_LABEL: Record<string, string> = {
  assignee: 'Assignee',
  logistic: 'Logistic',
  credit: 'Order credit',
  actor: 'Worked',
  cross_sell: 'Cross-sell',
  upsell: 'Upsell',
  recovery: 'Recovery',
  survey: 'Survey',
};

function roleLabel(role: string) {
  return ROLE_LABEL[role] ?? role;
}

export function OrderEmployeeTouchesCell({
  row,
}: {
  row: Pick<OrderListItem, 'assignedAgentName' | 'employeeTouches'>;
}) {
  const [open, setOpen] = React.useState(false);
  const touches = row.employeeTouches?.length
    ? row.employeeTouches
    : row.assignedAgentName
      ? [
          {
            userId: null as string | null,
            name: row.assignedAgentName,
            roles: ['assignee' as const],
          },
        ]
      : [];

  if (!touches.length) return <DataTableEmptyValue />;

  const primary = touches[0]!;
  const extra = Math.max(0, touches.length - 1);
  const copyValue = touches
    .map((t) => (t.teamName ? `${t.name} (${t.teamName})` : t.name))
    .join(', ');

  return (
    <>
      <div className="flex min-w-0 items-start gap-1">
        <DataTableCopyableText
          copyValue={copyValue}
          copyToastMessage="Employee copied"
          className="min-w-0 flex-1"
        >
          <DataTableEmployeeCell label={primary.name} />
          {primary.teamName ? (
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {primary.teamName}
              {extra > 0 ? ` · +${extra} more` : null}
            </p>
          ) : extra > 0 ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              +{extra} more
            </p>
          ) : null}
        </DataTableCopyableText>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-7 shrink-0 text-muted-foreground"
          aria-label="View employees on this order"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
        >
          <Users className="size-3.5" />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>People on this order</DialogTitle>
          </DialogHeader>
          <ul className="space-y-2">
            {touches.map((touch) => (
              <li
                key={`${touch.userId ?? 'n'}:${touch.name}`}
                className="rounded-md border px-3 py-2"
              >
                <p className="text-sm font-medium leading-snug">{touch.name}</p>
                {touch.teamName ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {touch.teamName}
                  </p>
                ) : null}
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {touch.roles.map((role) => (
                    <span
                      key={role}
                      className={cn(
                        'rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium',
                        'uppercase tracking-wide text-muted-foreground',
                      )}
                    >
                      {roleLabel(role)}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
