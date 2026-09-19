'use client';

import * as React from 'react';

import {
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
} from '@/components/data-table/page-size-options';

const DEFAULT_PAGE_SIZE_OPTIONS = [...CRM_PAGE_SIZE_OPTIONS];

/**
 * Client-side page slice for lists that already load the full filtered set.
 * Matches CrmDataTable’s controlled pagination contract (1-based page).
 */
export function useClientPagedRows<T>(
  rows: T[],
  options?: {
    initialPageSize?: number;
    pageSizeOptions?: number[];
    /** Reset to page 1 when this key changes (e.g. filter signature). */
    resetKey?: string | number;
  },
) {
  const pageSizeOptions = options?.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS;
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(() =>
    clampCrmPageSize(options?.initialPageSize ?? 25, 25),
  );

  React.useEffect(() => {
    setPage(1);
  }, [options?.resetKey]);

  React.useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(rows.length / pageSize) || 1);
    if (page > maxPage) setPage(maxPage);
  }, [rows.length, pageSize, page]);

  const pageRows = React.useMemo(() => {
    const start = (page - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [rows, page, pageSize]);

  const handlePageSizeChange = React.useCallback((size: number) => {
    setPageSize(clampCrmPageSize(size, 25));
    setPage(1);
  }, []);

  return {
    page,
    pageSize,
    pageRows,
    total: rows.length,
    pageSizeOptions,
    setPage,
    setPageSize: handlePageSizeChange,
    showPagination: rows.length > 0,
  };
}
