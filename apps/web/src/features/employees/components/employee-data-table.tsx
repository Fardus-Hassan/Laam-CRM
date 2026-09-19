'use client';

import * as React from 'react';
import type { AttendanceEmployee } from '@laam/types';

import { CrmDataTable } from '@/components/data-table';
import { CRM_PAGE_SIZE_OPTIONS } from '@/components/data-table/page-size-options';
import {
  buildEmployeeTableColumns,
  type EmployeeTableActions,
} from '@/features/employees/components/employee-table-columns';

type EmployeeDataTableProps = EmployeeTableActions & {
  rows: AttendanceEmployee[];
  isLoading?: boolean;
  page: number;
  pageSize: number;
  total: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  showPagination?: boolean;
  emptyMessage?: string;
};

export function EmployeeDataTable({
  rows,
  isLoading,
  page,
  pageSize,
  total,
  pageSizeOptions = [...CRM_PAGE_SIZE_OPTIONS],
  onPageChange,
  onPageSizeChange,
  showPagination,
  emptyMessage = 'No employees found.',
  canManage,
  busy,
  onView,
  onEdit,
  onDeactivate,
  onReactivate,
}: EmployeeDataTableProps) {
  const columns = React.useMemo(
    () =>
      buildEmployeeTableColumns({
        canManage,
        busy,
        onView,
        onEdit,
        onDeactivate,
        onReactivate,
      }),
    [canManage, busy, onView, onEdit, onDeactivate, onReactivate],
  );

  return (
    <CrmDataTable
      columns={columns}
      data={rows}
      getRowId={(row) => row.id}
      emptyMessage={emptyMessage}
      isLoading={isLoading}
      minTableWidth={1280}
      density="compact"
      entityLabel="employees"
      enableRowSelection={false}
      showToolbar={false}
      page={page}
      pageSize={pageSize}
      total={total}
      pageSizeOptions={pageSizeOptions}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      showPagination={showPagination}
    />
  );
}
