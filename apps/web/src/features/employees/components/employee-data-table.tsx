'use client';

import * as React from 'react';
import type { AttendanceEmployee } from '@laam/types';

import { CrmDataTable, type CrmSortState } from '@/components/data-table';
import { CRM_PAGE_SIZE_OPTIONS } from '@/components/data-table/page-size-options';
import {
  buildEmployeeTableColumns,
  type EmployeeTableActions,
} from '@/features/employees/components/employee-table-columns';
import { EmployeeTableMobileCard } from '@/features/employees/components/employee-table-mobile-card';

type EmployeeDataTableProps = EmployeeTableActions & {
  rows: AttendanceEmployee[];
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  isLoading?: boolean;
  page: number;
  pageSize: number;
  total: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  showPagination?: boolean;
  sort?: CrmSortState | null;
  onSortChange?: (sort: CrmSortState | null) => void;
  emptyMessage?: string;
  hiddenColumns?: Set<string>;
};

export function EmployeeDataTable({
  rows,
  selectedIds,
  onSelectionChange,
  isLoading,
  page,
  pageSize,
  total,
  pageSizeOptions = [...CRM_PAGE_SIZE_OPTIONS],
  onPageChange,
  onPageSizeChange,
  showPagination,
  sort,
  onSortChange,
  emptyMessage = 'No employees found.',
  canManage,
  busy,
  onView,
  onEdit,
  onDeactivate,
  onReactivate,
  onDelete,
  hiddenColumns,
}: EmployeeDataTableProps) {
  const actions = React.useMemo(
    () => ({
      canManage,
      busy,
      onView,
      onEdit,
      onDeactivate,
      onReactivate,
      onDelete,
    }),
    [canManage, busy, onView, onEdit, onDeactivate, onReactivate, onDelete],
  );

  const columns = React.useMemo(
    () => buildEmployeeTableColumns(actions, hiddenColumns),
    [actions, hiddenColumns],
  );

  const mobileCard = React.useCallback(
    (
      row: AttendanceEmployee,
      ctx: Parameters<typeof EmployeeTableMobileCard>[0]['ctx'],
    ) => <EmployeeTableMobileCard row={row} ctx={ctx} {...actions} />,
    [actions],
  );

  const selectionState = React.useMemo(
    () => ({ selectedIds, onChange: onSelectionChange }),
    [selectedIds, onSelectionChange],
  );

  return (
    <CrmDataTable
      columns={columns}
      data={rows}
      getRowId={(row) => row.id}
      emptyMessage={emptyMessage}
      isLoading={isLoading}
      minTableWidth={1100}
      density="compact"
      entityLabel="employees"
      selection={selectionState}
      enableRowSelection
      showToolbar={false}
      mobileCard={mobileCard}
      page={page}
      pageSize={pageSize}
      total={total}
      pageSizeOptions={pageSizeOptions}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      showPagination={showPagination}
      sort={sort}
      onSortChange={onSortChange}
      manualSorting
    />
  );
}
