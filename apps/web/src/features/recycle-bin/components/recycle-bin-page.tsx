'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import type { RecycleBinItem, RecycleEntityType } from '@laam/types';
import { RECYCLE_BIN_RETENTION_DAYS } from '@laam/types';
import { RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTable, clampCrmPageSize } from '@/components/data-table';
import { ActiveFilterChips } from '@/components/filters/active-filter-chips';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { recycleBinApi } from '@/features/recycle-bin/api/recycle-bin-api';
import {
  buildRecycleBinColumns,
  ENTITY_LABELS,
} from '@/features/recycle-bin/components/recycle-bin-columns';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';

const FILTERS = [
  'all',
  'order',
  'product',
  'brand',
  'category',
  'customer',
  'lead',
  'contact',
] as const;

const PAGE_SIZE_OPTIONS = [10, 20, 25, 50, 100];

export function RecycleBinPage() {
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const canManage = can('recycle.manage');

  const [items, setItems] = React.useState<RecycleBinItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [search, setSearch] = React.useState(queryParam(searchParams, 'q'));
  const [type, setType] = React.useState<(typeof FILTERS)[number]>(
    (FILTERS as readonly string[]).includes(queryParam(searchParams, 'type', 'all'))
      ? (queryParam(searchParams, 'type', 'all') as (typeof FILTERS)[number])
      : 'all',
  );
  const [page, setPage] = React.useState(
    Math.max(1, Number(queryParam(searchParams, 'page', '1')) || 1),
  );
  const [pageSize, setPageSize] = React.useState(
    clampCrmPageSize(Number(queryParam(searchParams, 'pageSize', '20')) || 20, 20),
  );
  usePersistQuery(
    [
      { key: 'q', value: search },
      { key: 'type', value: type, omit: 'all' },
      { key: 'page', value: String(page), omit: '1' },
      { key: 'pageSize', value: String(pageSize), omit: '20' },
    ],
    (next) => {
      setSearch(next.q || '');
      setType(
        (FILTERS as readonly string[]).includes(next.type || 'all')
          ? (next.type as (typeof FILTERS)[number])
          : 'all',
      );
      setPage(Math.max(1, Number(next.page || '1') || 1));
      setPageSize(clampCrmPageSize(Number(next.pageSize || '20') || 20, 20));
    },
  );

  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [purgeTarget, setPurgeTarget] = React.useState<RecycleBinItem | null>(null);
  const [bulkPurgeOpen, setBulkPurgeOpen] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await recycleBinApi.list({
        search: search || undefined,
        entityType: type === 'all' ? undefined : (type as RecycleEntityType),
        page,
        pageSize: Math.min(100, pageSize),
      });
      setItems(result.items);
      setTotal(result.total);
      setSelectedIds((prev) => {
        const keep = new Set<string>();
        for (const id of prev) {
          if (result.items.some((row) => row.id === id)) keep.add(id);
        }
        return keep;
      });
    } catch (error) {
      setItems([]);
      setTotal(0);
      setLoadError(
        error instanceof Error ? error.message : 'Could not load recycle bin',
      );
    } finally {
      setLoading(false);
    }
  }, [search, type, page, pageSize]);

  React.useEffect(() => {
    const t = setTimeout(() => void refresh(), search ? 250 : 0);
    return () => clearTimeout(t);
  }, [refresh, search]);

  React.useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [type, search, pageSize]);

  async function handleRestore(item: RecycleBinItem) {
    setBusyId(item.id);
    try {
      await recycleBinApi.restore(item.id);
      toast.success(`Restored “${item.title}”`);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Restore failed');
    } finally {
      setBusyId(null);
    }
  }

  async function handlePurge() {
    if (!purgeTarget) return;
    setBusyId(purgeTarget.id);
    try {
      await recycleBinApi.purge(purgeTarget.id);
      toast.success(`Permanently deleted “${purgeTarget.title}”`);
      setPurgeTarget(null);
      await refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Permanent delete failed',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkRestore() {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      const result = await recycleBinApi.bulkRestore(ids);
      toast.success(
        `Restored ${result.restored} item${result.restored === 1 ? '' : 's'}${
          result.failed ? ` · ${result.failed} failed` : ''
        }`,
      );
      setSelectedIds(new Set());
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Bulk restore failed');
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkPurge() {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      const result = await recycleBinApi.bulkPurge(ids);
      toast.success(
        `Permanently deleted ${result.purged} item${result.purged === 1 ? '' : 's'}${
          result.failed ? ` · ${result.failed} failed` : ''
        }`,
      );
      setBulkPurgeOpen(false);
      setSelectedIds(new Set());
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Bulk delete failed');
    } finally {
      setBulkBusy(false);
    }
  }

  const columns = React.useMemo(
    () =>
      buildRecycleBinColumns({
        busyId,
        canManage,
        onRestore: (item) => void handleRestore(item),
        onPurge: setPurgeTarget,
      }),
    [busyId, canManage],
  );

  const selection = React.useMemo(
    () => ({ selectedIds, onChange: setSelectedIds }),
    [selectedIds],
  );

  return (
    <PageShell
      title="Recycle Bin"
      description={`Soft-deleted items stay here for ${RECYCLE_BIN_RETENTION_DAYS} days, then are removed automatically.`}
    >
      <div className={ORDER_PAGE_GAP}>
        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">Deleted items</CardTitle>
          </CardHeader>
          <CardContent className={`${ORDER_SECTION_BODY_CLASS} space-y-4`}>
            <div className="flex flex-wrap gap-2">
              {FILTERS.map((t) => (
                <Button
                  key={t}
                  type="button"
                  size="sm"
                  variant={type === t ? 'default' : 'outline'}
                  onClick={() => setType(t)}
                >
                  {t === 'all' ? 'Orders' : ENTITY_LABELS[t]}
                </Button>
              ))}
            </div>

            <ActiveFilterChips
              chips={[
                ...(type !== 'all'
                  ? [{ id: 'type', label: ENTITY_LABELS[type as RecycleEntityType] }]
                  : []),
                ...(search.trim()
                  ? [{ id: 'search', label: `Search: ${search.trim()}` }]
                  : []),
              ]}
              onRemove={(id) => {
                if (id === 'type') setType('all');
                if (id === 'search') setSearch('');
              }}
              onClearAll={() => {
                setType('all');
                setSearch('');
              }}
            />

            {selectedIds.size > 0 ? (
              <Can permission="recycle.manage">
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
                  <span className="text-sm text-muted-foreground">
                    {selectedIds.size} selected
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkRestore()}
                  >
                    <RotateCcw className="size-4" />
                    Restore selected
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={bulkBusy}
                    onClick={() => setBulkPurgeOpen(true)}
                  >
                    <Trash2 className="size-4" />
                    Delete forever
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={bulkBusy}
                    onClick={() => setSelectedIds(new Set())}
                  >
                    Clear
                  </Button>
                </div>
              </Can>
            ) : null}

            {loadError ? (
              <p className="py-8 text-center text-sm text-destructive">{loadError}</p>
            ) : (
              <CrmDataTable
                columns={columns}
                data={items}
                getRowId={(row) => row.id}
                isLoading={loading}
                emptyMessage="Recycle bin is empty for this view."
                entityLabel="items"
                page={page}
                pageSize={Math.min(100, pageSize)}
                total={total}
                pageSizeOptions={[...PAGE_SIZE_OPTIONS]}
                onPageChange={setPage}
                onPageSizeChange={(size) => setPageSize(Math.min(100, size))}
                showPagination
                selection={canManage ? selection : undefined}
                enableRowSelection={canManage}
                search={search}
                onSearchChange={setSearch}
                searchPlaceholder="Search deleted items…"
                minTableWidth={840}
                density="compact"
              />
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(purgeTarget)}
        onOpenChange={(open) => !open && setPurgeTarget(null)}
        title="Delete permanently?"
        description={
          purgeTarget
            ? `Permanently delete “${purgeTarget.title}”? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete permanently"
        destructive
        loading={Boolean(purgeTarget && busyId === purgeTarget.id)}
        onConfirm={handlePurge}
      />

      <ConfirmDialog
        open={bulkPurgeOpen}
        onOpenChange={setBulkPurgeOpen}
        title={`Delete ${selectedIds.size} item${selectedIds.size === 1 ? '' : 's'} forever?`}
        description="This permanently removes the selected recycle-bin rows. It cannot be undone."
        confirmLabel="Delete forever"
        destructive
        loading={bulkBusy}
        onConfirm={handleBulkPurge}
      />
    </PageShell>
  );
}
