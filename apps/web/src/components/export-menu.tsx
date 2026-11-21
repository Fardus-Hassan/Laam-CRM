'use client';

import * as React from 'react';
import { Download } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import {
  downloadTable,
  type ReportBrand,
  type TableCell,
  type TableExportFormat,
} from '@/lib/export-csv';
import { cn } from '@/lib/utils';

type ExportMenuProps = {
  filename: string;
  headers: string[];
  rows: TableCell[][];
  disabled?: boolean;
  /** Shown as native tooltip when the button is disabled. */
  disabledHint?: string;
  label?: string;
  className?: string;
  size?: 'default' | 'sm' | 'icon';
  variant?: 'default' | 'outline' | 'ghost' | 'secondary';
  /** Report title shown on branded PDF header. */
  title?: string;
  subtitle?: string;
  onExport?: (format: TableExportFormat, brand: ReportBrand) => void;
  /** Optional controls above CSV/Excel/PDF (e.g. Include empty). */
  menuExtra?: React.ReactNode;
};

export function ExportMenu({
  filename,
  headers,
  rows,
  disabled,
  disabledHint,
  label = 'Export',
  className,
  size = 'sm',
  variant = 'outline',
  title,
  subtitle,
  onExport,
  menuExtra,
}: ExportMenuProps) {
  const brand = useReportBrand(title ?? filename, subtitle);
  const blocked = disabled || (!onExport && rows.length === 0);

  function handle(format: TableExportFormat) {
    if (onExport) {
      onExport(format, brand);
      return;
    }
    downloadTable(filename, headers, rows, format, brand);
  }

  const trigger = (
    <Button
      type="button"
      size={size}
      variant={variant}
      disabled={blocked}
      className={cn(className)}
    >
      <Download className="size-4" />
      {label}
    </Button>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {blocked && disabledHint ? (
          <span
            className="inline-flex"
            title={disabledHint}
            aria-label={disabledHint}
          >
            {trigger}
          </span>
        ) : (
          trigger
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[11rem]">
        {menuExtra ? (
          <>
            <div className="px-2 py-1.5">{menuExtra}</div>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem disabled={blocked} onClick={() => handle('csv')}>
          CSV
        </DropdownMenuItem>
        <DropdownMenuItem disabled={blocked} onClick={() => handle('excel')}>
          Excel
        </DropdownMenuItem>
        <DropdownMenuItem disabled={blocked} onClick={() => handle('pdf')}>
          PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
