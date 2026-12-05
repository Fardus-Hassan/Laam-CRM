'use client';

import type { RecycleBinItem, RecycleEntityType } from '@laam/types';
import { RotateCcw, Trash2 } from 'lucide-react';

import type { CrmColumnDef } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';

const ENTITY_LABELS: Record<RecycleEntityType, string> = {
  order: 'Order',
  customer: 'Customer',
  product: 'Product',
  brand: 'Brand',
  category: 'Category',
  lead: 'Lead',
  contact: 'Contact',
};

export function buildRecycleBinColumns(opts: {
  busyId: string | null;
  canManage: boolean;
  onRestore: (item: RecycleBinItem) => void;
  onPurge: (item: RecycleBinItem) => void;
}): CrmColumnDef<RecycleBinItem>[] {
  return [
    {
      id: 'entityType',
      accessorKey: 'entityType',
      header: 'Type',
      cell: ({ row }) => (
        <Badge variant="outline">{ENTITY_LABELS[row.original.entityType]}</Badge>
      ),
      meta: { label: 'Type', priority: 'primary' },
    },
    {
      id: 'title',
      accessorKey: 'title',
      header: 'Item',
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="font-medium">{row.original.title}</p>
          {row.original.subtitle ? (
            <p className="text-xs text-muted-foreground">{row.original.subtitle}</p>
          ) : null}
        </div>
      ),
      meta: { label: 'Item', priority: 'primary' },
    },
    {
      id: 'deletedBy',
      accessorKey: 'deletedBy',
      header: 'Deleted by',
      meta: { label: 'Deleted by', priority: 'secondary' },
    },
    {
      id: 'deletedAt',
      accessorKey: 'deletedAt',
      header: 'Deleted at',
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {formatDateTime(row.original.deletedAt)}
        </span>
      ),
      meta: { label: 'Deleted at', priority: 'secondary' },
    },
    {
      id: 'purgeAt',
      accessorKey: 'purgeAt',
      header: 'Auto-purge',
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {formatDateTime(row.original.purgeAt)}
        </span>
      ),
      meta: { label: 'Auto-purge', priority: 'hidden-mobile' },
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) =>
        opts.canManage ? (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={opts.busyId === row.original.id}
              onClick={() => opts.onRestore(row.original)}
            >
              <RotateCcw className="size-4" />
              Restore
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive"
              disabled={opts.busyId === row.original.id}
              onClick={() => opts.onPurge(row.original)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ) : null,
      meta: { label: 'Actions', priority: 'primary', align: 'middle' },
    },
  ];
}

export { ENTITY_LABELS };
