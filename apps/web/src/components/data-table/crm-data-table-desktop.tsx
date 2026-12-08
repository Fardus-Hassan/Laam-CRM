'use client';

import * as React from 'react';
import type { CSSProperties } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { flexRender, type Cell, type Row, type Table as TanStackTable } from '@tanstack/react-table';
import { ChevronDown, ChevronRight } from 'lucide-react';

import {
  CrmDataTableColumnHeader,
  getColumnMeta,
  getPinningClassName,
  getPinningStyles,
} from '@/components/data-table/crm-data-table-column-header';
import type { CrmColumnMeta, CrmDataTableDensity } from '@/components/data-table/crm-data-table-types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useDragToScroll } from '@/hooks/use-drag-to-scroll';

const TABLE_CELL_BORDER = 'border-r border-b border-border';
const TABLE_OUTER_BORDER = 'border-l border-t border-border';

/** Hide scrollbar on sticky header strip — body shows the real horizontal bar. */
const HIDE_SCROLLBAR =
  '[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden';

/** Below this, render every row (virtual overhead not worth it). */
const VIRTUALIZE_FROM = 80;

function getColumnSizeStyle(column: {
  getSize: () => number;
  columnDef: { minSize?: number; maxSize?: number };
}): CSSProperties {
  const size = column.getSize();
  const minSize = column.columnDef.minSize ?? size;
  const maxSize = column.columnDef.maxSize;
  const isFixed = maxSize != null && maxSize <= size;
  return {
    width: size,
    minWidth: minSize,
    ...(isFixed ? { maxWidth: maxSize } : null),
  };
}

/** Desktop uses the inner scrollport. Phone scrolls the document so pull-to-refresh works. */
function getDashboardScrollport(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const port = document.querySelector<HTMLElement>('[data-dashboard-scrollport]');
  const overflowY = port ? getComputedStyle(port).overflowY : '';
  if (port && (overflowY === 'auto' || overflowY === 'scroll')) return port;
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

function isDocumentScroller(scrollParent: HTMLElement): boolean {
  return (
    scrollParent === document.scrollingElement ||
    scrollParent === document.documentElement ||
    scrollParent === document.body
  );
}

/** Offset of `el` from the top of `scrollParent`'s scrollable content. */
function offsetInScrollParent(el: HTMLElement | null, scrollParent: HTMLElement | null): number {
  if (!el || !scrollParent) return 0;
  if (isDocumentScroller(scrollParent)) {
    return el.getBoundingClientRect().top + window.scrollY;
  }
  const elRect = el.getBoundingClientRect();
  const parentRect = scrollParent.getBoundingClientRect();
  return elRect.top - parentRect.top + scrollParent.scrollTop;
}

type CrmDataTableDesktopProps<T> = {
  table: TanStackTable<T>;
  density: CrmDataTableDensity;
  minTableWidth?: number | string;
  isTablet?: boolean;
  expandedRows?: Record<string, boolean>;
  onToggleExpanded?: (rowId: string) => void;
  hiddenOnTablet?: string[];
  className?: string;
  /**
   * Renders inside the sticky top shell above the column headers
   * (e.g. “Showing…” + Rows control).
   */
  stickyTopSlot?: React.ReactNode;
  getRowClassName?: (row: T) => string | undefined;
  getRowTitle?: (row: T) => string | undefined;
  onRowClick?: (row: T) => void;
};

/**
 * Full-height table (no max-height). Vertical scroll = dashboard scrollport.
 * Sticky header shell (meta + column headers). Horizontal strips stay in sync;
 * drag thead left/right like before.
 * Large row counts use element virtualization against the dashboard scrollport.
 */
export function CrmDataTableDesktop<T>({
  table,
  density,
  minTableWidth,
  isTablet,
  expandedRows,
  onToggleExpanded,
  hiddenOnTablet = [],
  className,
  stickyTopSlot,
  getRowClassName,
  getRowTitle,
  onRowClick,
}: CrmDataTableDesktopProps<T>) {
  const cellPadding = density === 'compact' ? 'py-2' : 'py-3';
  const showExpand = Boolean(isTablet && hiddenOnTablet.length > 0);
  const headerScrollRef = useDragToScroll<HTMLDivElement>({ handleSelector: 'thead' });
  const bodyScrollRef = React.useRef<HTMLDivElement>(null);
  const tbodyRef = React.useRef<HTMLTableSectionElement>(null);
  const syncing = React.useRef(false);
  const [scrollParent, setScrollParent] = React.useState<HTMLElement | null>(null);
  const [scrollMargin, setScrollMargin] = React.useState(0);

  const rows = table.getRowModel().rows;
  const useVirtual = rows.length >= VIRTUALIZE_FROM;
  const estimateSize = density === 'compact' ? 72 : 96;
  const colCount = table.getVisibleLeafColumns().length;

  React.useLayoutEffect(() => {
    if (!useVirtual) {
      setScrollParent(null);
      setScrollMargin(0);
      return;
    }
    const parent = getDashboardScrollport();
    setScrollParent(parent);
    setScrollMargin(offsetInScrollParent(tbodyRef.current, parent));
  }, [useVirtual, rows.length, stickyTopSlot]);

  const virtualizer = useVirtualizer({
    count: useVirtual ? rows.length : 0,
    getScrollElement: () => scrollParent,
    estimateSize: () => estimateSize,
    overscan: 12,
    scrollMargin,
  });

  React.useEffect(() => {
    if (!useVirtual) return;
    virtualizer.measure();
  }, [useVirtual, expandedRows, scrollParent, scrollMargin, virtualizer]);

  function syncScroll(source: 'header' | 'body') {
    if (syncing.current) return;
    const header = headerScrollRef.current;
    const body = bodyScrollRef.current;
    if (!header || !body) return;
    syncing.current = true;
    if (source === 'header') body.scrollLeft = header.scrollLeft;
    else header.scrollLeft = body.scrollLeft;
    requestAnimationFrame(() => {
      syncing.current = false;
    });
  }

  const totalColumnWidth = table.getTotalSize();
  const minWidthPx =
    typeof minTableWidth === 'number'
      ? Math.max(minTableWidth, totalColumnWidth)
      : typeof minTableWidth === 'string'
        ? minTableWidth
        : totalColumnWidth;

  const leafColumns = table.getVisibleLeafColumns();
  const tableStyle: CSSProperties = {
    width: '100%',
    minWidth: minWidthPx,
  };

  const colgroup = (
    <colgroup>
      {leafColumns.map((column) => (
        <col key={column.id} style={getColumnSizeStyle(column)} />
      ))}
    </colgroup>
  );

  const sharedTableClass = cn(
    'w-full caption-bottom border-separate border-spacing-0 text-sm table-fixed',
    TABLE_OUTER_BORDER,
    className,
  );

  const virtualItems = useVirtual && scrollParent ? virtualizer.getVirtualItems() : [];
  const paddingTop =
    virtualItems.length > 0 ? Math.max(0, virtualItems[0]!.start - scrollMargin) : 0;
  const paddingBottom =
    virtualItems.length > 0
      ? Math.max(
          0,
          virtualizer.getTotalSize() -
            (virtualItems[virtualItems.length - 1]!.end - scrollMargin),
        )
      : 0;

  return (
    <div className="min-w-0">
      {/*
        Sticky to dashboard page scroll (under app header h-12 / sm:h-14 / md:h-16).
        Meta + column headers pin together. No fixed table height.
      */}
      <div
        className={cn(
          'sticky z-30 border-b border-border/70 bg-card shadow-sm',
          // DashboardHeader is h-12 / sm:h-14 / md:h-16. A larger top inset
          // leaves a gap where the next row peeks between the app bar and this header.
          'top-12 sm:top-14 md:top-16',
        )}
      >
        {stickyTopSlot}

        <div
          ref={headerScrollRef}
          onScroll={() => syncScroll('header')}
          className={cn(
            'custom-scrollbar overflow-x-auto overflow-y-hidden overscroll-x-contain',
            HIDE_SCROLLBAR,
            'cursor-grab [&[data-drag-scrolling=true]]:cursor-grabbing',
          )}
        >
          <table className={sharedTableClass} style={tableStyle}>
            {colgroup}
            <thead className="select-none [&_*]:select-none">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id} className="hover:bg-transparent">
                  {headerGroup.headers.map((header) => {
                    const meta = getColumnMeta(header);
                    const pinned = header.column.getIsPinned();
                    return (
                      <th
                        key={header.id}
                        colSpan={header.colSpan}
                        className={cn(
                          'h-10 bg-card px-3 py-2.5 text-left align-middle text-[11px] font-semibold tracking-wide text-muted-foreground uppercase',
                          TABLE_CELL_BORDER,
                          meta.headerClassName,
                          getPinningClassName(header.column),
                          pinned && 'z-40',
                        )}
                        style={{
                          ...getColumnSizeStyle(header.column),
                          ...getPinningStyles(header.column),
                        }}
                      >
                        {header.isPlaceholder || header.column.id === '__expand' ? null : (
                          <CrmDataTableColumnHeader header={header} />
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
          </table>
        </div>
      </div>

      {/* Natural height body — page scrolls vertically. Only horizontal overflow. */}
      <div
        ref={bodyScrollRef}
        onScroll={() => syncScroll('body')}
        className="custom-scrollbar min-w-0 overflow-x-auto overscroll-x-contain"
      >
        <table className={sharedTableClass} style={tableStyle}>
          {colgroup}
          <tbody ref={tbodyRef} className="select-text">
            {useVirtual && scrollParent ? (
              <>
                {paddingTop > 0 ? (
                  <tr aria-hidden>
                    <td
                      colSpan={colCount}
                      style={{ height: paddingTop, padding: 0, border: 'none' }}
                    />
                  </tr>
                ) : null}
                {virtualItems.map((item) => {
                  const row = rows[item.index];
                  if (!row) return null;
                  return (
                    <DesktopRow
                      key={row.id}
                      row={row}
                      table={table}
                      cellPadding={cellPadding}
                      showExpand={showExpand}
                      hiddenOnTablet={hiddenOnTablet}
                      expanded={expandedRows?.[row.id] ?? false}
                      onToggleExpanded={onToggleExpanded}
                      rowClassName={getRowClassName?.(row.original)}
                      rowTitle={getRowTitle?.(row.original)}
                      onRowClick={onRowClick}
                      virtualIndex={item.index}
                      measureRef={virtualizer.measureElement}
                    />
                  );
                })}
                {paddingBottom > 0 ? (
                  <tr aria-hidden>
                    <td
                      colSpan={colCount}
                      style={{ height: paddingBottom, padding: 0, border: 'none' }}
                    />
                  </tr>
                ) : null}
              </>
            ) : (
              rows.map((row) => (
                <DesktopRow
                  key={row.id}
                  row={row}
                  table={table}
                  cellPadding={cellPadding}
                  showExpand={showExpand}
                  hiddenOnTablet={hiddenOnTablet}
                  expanded={expandedRows?.[row.id] ?? false}
                  onToggleExpanded={onToggleExpanded}
                  rowClassName={getRowClassName?.(row.original)}
                  rowTitle={getRowTitle?.(row.original)}
                  onRowClick={onRowClick}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DesktopRow<T>({
  row,
  table,
  cellPadding,
  showExpand,
  hiddenOnTablet,
  expanded,
  onToggleExpanded,
  rowClassName,
  rowTitle,
  onRowClick,
  virtualIndex,
  measureRef,
}: {
  row: Row<T>;
  table: TanStackTable<T>;
  cellPadding: string;
  showExpand: boolean;
  hiddenOnTablet: string[];
  expanded: boolean;
  onToggleExpanded?: (rowId: string) => void;
  rowClassName?: string;
  rowTitle?: string;
  onRowClick?: (row: T) => void;
  virtualIndex?: number;
  measureRef?: (node: HTMLTableRowElement | null) => void;
}) {
  const isSelected = row.getIsSelected();
  const colSpan = table.getVisibleLeafColumns().length;

  return (
    <>
      <tr
        data-state={isSelected ? 'selected' : undefined}
        data-index={virtualIndex}
        ref={measureRef}
        title={rowTitle}
        onClick={
          onRowClick
            ? (event) => {
                const target = event.target;
                if (!(target instanceof Element)) return;
                if (
                  target.closest(
                    'a, button, input, textarea, select, label, [role="button"], [role="checkbox"], [role="menuitem"], [data-no-row-click]',
                  )
                ) {
                  return;
                }
                onRowClick(row.original);
              }
            : undefined
        }
        className={cn(
          'group transition-colors',
          'border-l-2 border-l-transparent hover:border-l-[var(--brand-accent,#E8B931)]',
          isSelected && 'border-l-[var(--brand-accent,#E8B931)]',
          onRowClick && 'cursor-pointer',
          rowClassName,
        )}
      >
        {row.getVisibleCells().map((cell) => (
          <DataCell
            key={cell.id}
            cell={cell}
            cellPadding={cellPadding}
            showExpand={showExpand}
            expanded={expanded}
            onToggleExpanded={() => onToggleExpanded?.(row.id)}
          />
        ))}
      </tr>
      {showExpand && expanded ? (
        <tr className="bg-muted/20">
          <td colSpan={colSpan} className={cn(TABLE_CELL_BORDER, 'px-4 py-3')}>
            <ExpandedRowDetails row={row} hiddenColumnIds={hiddenOnTablet} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

function DataCell<T>({
  cell,
  cellPadding,
  showExpand,
  expanded,
  onToggleExpanded,
}: {
  cell: Cell<T, unknown>;
  cellPadding: string;
  showExpand: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
}) {
  const meta = (cell.column.columnDef.meta as CrmColumnMeta | undefined) ?? {};
  const pinned = cell.column.getIsPinned();

  if (cell.column.id === '__expand') {
    return (
      <td
        className={cn(
          cellPadding,
          'w-10 bg-card group-hover:bg-[color-mix(in_oklab,var(--brand-accent,#E8B931)_18%,var(--card))] group-data-[state=selected]:bg-[color-mix(in_oklab,var(--brand-accent,#E8B931)_14%,var(--card))]',
          TABLE_CELL_BORDER,
        )}
        style={{ ...getColumnSizeStyle(cell.column), ...getPinningStyles(cell.column) }}
      >
        {showExpand ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7"
            data-no-drag-scroll
            onClick={onToggleExpanded}
            aria-label={expanded ? 'Collapse row' : 'Expand row'}
          >
            {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </Button>
        ) : null}
      </td>
    );
  }

  return (
    <td
      className={cn(
        cellPadding,
        'overflow-hidden bg-card px-3 text-sm group-hover:bg-[color-mix(in_oklab,var(--brand-accent,#E8B931)_18%,var(--card))] group-data-[state=selected]:bg-[color-mix(in_oklab,var(--brand-accent,#E8B931)_14%,var(--card))]',
        TABLE_CELL_BORDER,
        meta.cellClassName,
        meta.align === 'top' && 'align-top whitespace-normal',
        meta.align === 'middle' && 'align-middle whitespace-nowrap',
        meta.align === 'center' && 'align-middle text-center whitespace-normal',
        getPinningClassName(cell.column),
        pinned && 'z-20',
      )}
      style={{
        ...getColumnSizeStyle(cell.column),
        ...getPinningStyles(cell.column),
      }}
    >
      {flexRender(cell.column.columnDef.cell, cell.getContext())}
    </td>
  );
}

function ExpandedRowDetails<T>({
  row,
  hiddenColumnIds,
}: {
  row: Row<T>;
  hiddenColumnIds: string[];
}) {
  const cells = row.getAllCells().filter((cell) => hiddenColumnIds.includes(cell.column.id));

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cells.map((cell) => {
        const meta = (cell.column.columnDef.meta as CrmColumnMeta | undefined) ?? {};
        const label =
          meta.label ??
          (typeof cell.column.columnDef.header === 'string'
            ? cell.column.columnDef.header
            : cell.column.id);
        return (
          <div key={cell.id} className="space-y-1 rounded-md border border-border/60 bg-card p-2">
            <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              {label}
            </p>
            <div className="text-sm">
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </div>
          </div>
        );
      })}
    </div>
  );
}
