'use client';

import { Columns3 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type ReportColumnChoice = {
  id: string;
  label: string;
  locked?: boolean;
};

/** Show/hide columns — same set drives on-screen table and PDF/CSV export. */
export function ReportColumnsMenu({
  columns,
  hidden,
  onHiddenChange,
  label = 'Columns',
  menuTitle = 'Toggle columns',
  menuHint,
}: {
  columns: ReportColumnChoice[];
  hidden: Set<string>;
  onHiddenChange: (next: Set<string>) => void;
  label?: string;
  /** Dropdown header (e.g. "Report columns"). */
  menuTitle?: string;
  /** Optional one-line hint under the title. */
  menuHint?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="gap-1.5">
          <Columns3 className="size-3.5" />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="font-medium">{menuTitle}</DropdownMenuLabel>
        {menuHint ? (
          <p className="px-2 pb-1.5 text-[11px] leading-snug text-muted-foreground">
            {menuHint}
          </p>
        ) : null}
        <DropdownMenuSeparator />
        {columns.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={!hidden.has(column.id)}
            disabled={column.locked}
            onCheckedChange={(checked) => {
              if (column.locked) return;
              const next = new Set(hidden);
              if (checked) next.delete(column.id);
              else next.add(column.id);
              onHiddenChange(next);
            }}
          >
            {column.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export type ExportColumnDef<T> = ReportColumnChoice & {
  value: (row: T) => string | number;
};

/** Build export headers/rows from the same visibility set as the screen. */
export function buildVisibleExport<T>(
  columns: ExportColumnDef<T>[],
  hidden: Set<string>,
  rows: T[],
): { headers: string[]; rows: Array<Array<string | number>> } {
  const visible = columns.filter((c) => !hidden.has(c.id));
  return {
    headers: visible.map((c) => c.label),
    rows: rows.map((row) => visible.map((c) => c.value(row))),
  };
}
