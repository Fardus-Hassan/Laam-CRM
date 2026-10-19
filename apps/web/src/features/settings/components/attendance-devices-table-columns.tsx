'use client';

import type { AttendanceDevice, AttendanceEmployee, AttendancePunch } from '@laam/types';
import { Pencil, Trash2 } from 'lucide-react';

import { Can } from '@/components/auth/can';
import type { CrmColumnDef } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function buildDeviceTableColumns(actions: {
  onEdit?: (device: AttendanceDevice) => void;
  onDelete: (id: string) => void;
  formatWhen: (iso: string | null | undefined) => string;
}): CrmColumnDef<AttendanceDevice>[] {
  return [
    {
      id: 'name',
      accessorKey: 'name',
      header: 'Name',
      meta: { priority: 'primary', label: 'Name' },
      cell: ({ row }) => (
        <span className="font-medium">{row.original.name}</span>
      ),
    },
    {
      id: 'serial',
      accessorKey: 'serialNumber',
      header: 'Serial',
      meta: { priority: 'primary', label: 'Serial' },
      cell: ({ row }) => (
        <span className="font-mono text-[11px]">{row.original.serialNumber}</span>
      ),
    },
    {
      id: 'model',
      accessorKey: 'deviceModel',
      header: 'Model',
      meta: { priority: 'secondary', label: 'Model' },
      cell: ({ row }) => row.original.deviceModel ?? '—',
    },
    {
      id: 'location',
      accessorKey: 'locationName',
      header: 'Location',
      meta: { priority: 'secondary', label: 'Location' },
      cell: ({ row }) => row.original.locationName ?? '—',
    },
    {
      id: 'lastSeen',
      accessorKey: 'lastSeenAt',
      header: 'Last seen',
      meta: { priority: 'secondary', label: 'Last seen' },
      cell: ({ row }) => actions.formatWhen(row.original.lastSeenAt),
    },
    {
      id: 'status',
      accessorKey: 'enabled',
      header: 'Status',
      meta: { priority: 'primary', label: 'Status' },
      cell: ({ row }) => (
        <Badge variant={row.original.enabled ? 'success' : 'secondary'}>
          {row.original.enabled ? 'Active' : 'Off'}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { priority: 'primary', label: 'Actions', align: 'middle' },
      size: 88,
      cell: ({ row }) => (
        <div className="flex justify-end gap-0.5">
          {actions.onEdit ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => actions.onEdit?.(row.original)}
              aria-label={`Edit ${row.original.name}`}
            >
              <Pencil className="size-3.5" />
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => actions.onDelete(row.original.id)}
            aria-label={`Remove ${row.original.name}`}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      ),
    },
  ];
}

export function buildPinTableColumns(): CrmColumnDef<AttendanceEmployee>[] {
  return [
    {
      id: 'pin',
      accessorKey: 'devicePin',
      header: 'PIN',
      meta: { priority: 'primary', label: 'PIN' },
      cell: ({ row }) => (
        <span className="font-mono">{row.original.devicePin}</span>
      ),
    },
    {
      id: 'name',
      accessorKey: 'name',
      header: 'Name',
      meta: { priority: 'primary', label: 'Name' },
    },
    {
      id: 'crmUser',
      accessorKey: 'userEmail',
      header: 'CRM user',
      meta: { priority: 'secondary', label: 'CRM user' },
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.userEmail || '—'}
        </span>
      ),
    },
    {
      id: 'code',
      accessorKey: 'employeeCode',
      header: 'Code',
      meta: { priority: 'secondary', label: 'Code' },
      cell: ({ row }) => row.original.employeeCode ?? '—',
    },
  ];
}

export function buildPunchTableColumns(actions: {
  deletingPunchId: string | null;
  onDelete: (punch: AttendancePunch) => void;
  formatWhen: (iso: string | null | undefined) => string;
}): CrmColumnDef<AttendancePunch>[] {
  return [
    {
      id: 'when',
      accessorKey: 'punchedAt',
      header: 'When',
      meta: { priority: 'primary', label: 'When' },
      cell: ({ row }) => actions.formatWhen(row.original.punchedAt),
    },
    {
      id: 'pin',
      accessorKey: 'devicePin',
      header: 'PIN',
      meta: { priority: 'primary', label: 'PIN' },
      cell: ({ row }) => (
        <span className="font-mono">{row.original.devicePin}</span>
      ),
    },
    {
      id: 'employee',
      accessorKey: 'employeeName',
      header: 'Employee',
      meta: { priority: 'primary', label: 'Employee' },
      cell: ({ row }) => row.original.employeeName ?? '—',
    },
    {
      id: 'source',
      header: 'Source',
      meta: { priority: 'secondary', label: 'Source' },
      cell: ({ row }) => {
        const isManual = row.original.serialNumber === 'MANUAL';
        return (
          <Badge
            variant={isManual ? 'secondary' : 'success'}
            className="text-[10px]"
          >
            {isManual ? 'Manual' : 'Device'}
          </Badge>
        );
      },
    },
    {
      id: 'device',
      header: 'Device',
      meta: { priority: 'secondary', label: 'Device' },
      cell: ({ row }) => {
        const punch = row.original;
        const isManual = punch.serialNumber === 'MANUAL';
        return isManual
          ? 'Correction'
          : (punch.deviceName ?? punch.serialNumber);
      },
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { priority: 'primary', label: 'Actions', align: 'middle' },
      size: 48,
      cell: ({ row }) => {
        const punch = row.original;
        if (punch.serialNumber !== 'MANUAL') return null;
        return (
          <Can permission={['attendance.manage', 'settings.manage']}>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={actions.deletingPunchId === punch.id}
              onClick={() => actions.onDelete(punch)}
              aria-label="Delete manual punch"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </Can>
        );
      },
    },
  ];
}
