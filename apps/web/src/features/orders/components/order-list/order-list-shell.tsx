'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { BulkActionId, OrderListFilters, OrderListRow } from '@laam/types';
import { INCOMPLETE_ORDER_STATUS } from '@laam/types';
import { ScanLine, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { BulkStopError, useBulkProgress } from '@/components/bulk-progress/bulk-progress-provider';
import { CrmSummaryStrip } from '@/features/crm/components/crm-summary-strip';
import { EmptyState } from '@/components/layout/empty-state';
import { PageShell } from '@/components/layout/page-shell';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { incompleteOrdersApi } from '@/features/orders/api/incomplete-orders-api';
import { IncompleteOrdersPanel } from '@/features/orders/components/order-list/incomplete-orders-panel';
import { requestOrderNavCountsRefresh } from '@/features/orders/data/order-status-counts-store';
import type { OrderQueueContext } from '@/features/orders/config/order-queue-resolver';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { OrderDataTable } from '@/features/orders/components/order-list/order-data-table';
import {
  EMPTY_FILTERS,
  type OrderFilterValues,
} from '@/features/orders/components/order-list/order-filter-panel';
import { OrderAgentSummaryDialog } from '@/features/orders/components/order-list/order-agent-summary-dialog';
import { OrderGroupByStatus } from '@/features/orders/components/order-list/order-group-by-status';
import { OrderListToolbar } from '@/features/orders/components/order-list/order-list-toolbar';
import { OrderScanTable } from '@/features/orders/components/order-list/order-scan-table';
import { OrderNoteModal } from '@/features/orders/components/order-list/modals/order-note-modal';
import { OrderQueueTabs } from '@/features/orders/components/order-list/order-queue-tabs';
import { OrderSalesSummaryPanel } from '@/features/orders/components/order-list/order-sales-summary-panel';
import { OrderSelectionBar } from '@/features/orders/components/order-list/order-selection-bar';
import { StatusTransitionShortcuts } from '@/features/orders/components/shared/status-transition-shortcuts';
import { useOrderMutations } from '@/features/orders/hooks/use-order-mutations';
import { useOrderRowsList } from '@/features/orders/hooks/use-order-rows-list';
import { useStatusTransitionShortcuts } from '@/features/orders/hooks/use-status-transition-shortcuts';
import { invalidateOrderQueryCaches } from '@/features/orders/data/order-query-cache';
import { ORDERS_REALTIME_CHANGED } from '@/features/orders/data/order-realtime-store';
import { createOrdersListBreadcrumbs } from '@/features/orders/lib/order-breadcrumbs';
import { shouldRefreshOrderListForRealtime } from '@/features/orders/lib/order-realtime-relevance';
import type { OrderRealtimePayload } from '@/features/orders/lib/order-realtime-stream';
import {
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
} from '@/components/data-table/page-size-options';
import { formatCurrency } from '@/lib/format';
import { usePageDataRefresh } from '@/lib/page-data-refresh';
import { cn } from '@/lib/utils';
import { buildOrderSalesSummaryFromListSummary } from '@laam/types';
import {
  ORDER_URL_DEFAULTS,
  ORDER_URL_FIELDS,
  orderFiltersFromParams,
  orderFiltersToUrlValues,
} from '@/features/orders/lib/order-list-url';
import { syncFilterUrl } from '@/lib/url-filters';

type OrderListShellProps = {
  queue: OrderQueueContext;
};

const PAGE_SIZE_OPTIONS = [...CRM_PAGE_SIZE_OPTIONS];

/** Needs the live API — mock mode has no assignee data to summarise honestly. */
const AGENT_SUMMARY_AVAILABLE = process.env.NEXT_PUBLIC_USE_API === 'true';

const INCOMPLETE_HIDDEN_BULK_ACTIONS = new Set<BulkActionId>([
  'submit_pathao',
  'submit_carrybee',
  'update_courier_status',
  'courier_cancel',
  'courier_unlink',
  'print_barcode',
  // Incomplete uses its own Delete button, shown only when this action is checked.
  'delete',
]);

export function OrderListShell({ queue }: OrderListShellProps) {
  const router = useRouter();
  const { run } = useBulkProgress();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [search, setSearch] = React.useState(searchParams.get('search') ?? '');
  const [page, setPage] = React.useState(Number(searchParams.get('page') ?? 1));
  const [pageSize, setPageSize] = React.useState(
    clampCrmPageSize(Number(searchParams.get('pageSize') ?? 10)),
  );
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [sort, setSort] = React.useState<{ id: string; desc: boolean } | null>(
    null,
  );
  const initialQuery = orderFiltersFromParams(searchParams);
  const [filters, setFilters] = React.useState<OrderFilterValues>(
    initialQuery.filters,
  );
  const [noteRow, setNoteRow] = React.useState<OrderListRow | null>(null);
  const [listVersion, setListVersion] = React.useState(0);
  const [liveVersion, setLiveVersion] = React.useState(0);
  const [incompleteReason, setIncompleteReason] = React.useState<
    string | undefined
  >(initialQuery.reason);
  const urlHydrated = React.useRef(false);
  const urlSigRef = React.useRef('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [agentSummaryOpen, setAgentSummaryOpen] = React.useState(false);
  const [scanOpen, setScanOpen] = React.useState(false);
  const [openStatusShortcut, setOpenStatusShortcut] = React.useState<
    string | null
  >(null);
  const clearOpenStatusShortcut = React.useCallback(() => {
    setOpenStatusShortcut(null);
  }, []);
  const { updateNote } = useOrderMutations();
  const isIncompleteQueue = queue.statusFilter === INCOMPLETE_ORDER_STATUS;
  const { can } = usePermissions();
  const canDeleteIncomplete =
    isIncompleteQueue &&
    can('orders.cancel') &&
    queue.bulkActions.includes('delete');

  // Incomplete: newest Woo/CRM activity first. Other queues keep createdAt default.
  React.useEffect(() => {
    setSort(isIncompleteQueue ? { id: 'date', desc: true } : null);
  }, [isIncompleteQueue]);

  const debouncedSearch = useDebouncedValue(search, 300);
  const searchParamsKey = searchParams.toString();

  React.useEffect(() => {
    syncFilterUrl({
      hydrated: urlHydrated,
      localSigRef: urlSigRef,
      searchParamsKey,
      pathname,
      router,
      fields: ORDER_URL_FIELDS,
      values: orderFiltersToUrlValues(filters, incompleteReason),
      defaults: ORDER_URL_DEFAULTS,
      applyParsed: (parsed) => {
        const next = orderFiltersFromParams(
          new URLSearchParams(searchParamsKey),
        );
        setFilters(next.filters);
        setIncompleteReason(next.reason);
        void parsed;
      },
      writeExtra: (params) => {
        if (debouncedSearch) params.set('search', debouncedSearch);
        else params.delete('search');
        params.set('page', String(page));
        params.set('pageSize', String(pageSize));
        // `status` belongs to the queue. All Orders keeps its own filter in `orderStatus`.
        if (queue.courierFilter) {
          params.delete('status');
          params.set('courier', queue.courierFilter.provider);
          params.set('courierStatusSlug', queue.courierFilter.slug);
          if (queue.parentSlug && !pathname.includes('/queues/')) {
            params.set('tabParent', queue.parentSlug);
          } else {
            params.delete('tabParent');
          }
        } else if (queue.kind === 'all') {
          params.delete('status');
          params.delete('tabParent');
        } else if (queue.statusFilter) {
          params.set('status', queue.statusFilter);
          params.delete('courier');
          params.delete('courierStatusSlug');
          params.delete('tabParent');
        } else {
          params.delete('status');
          params.delete('tabParent');
        }
      },
    });
  }, [
    debouncedSearch,
    filters,
    incompleteReason,
    page,
    pageSize,
    pathname,
    queue.courierFilter,
    queue.kind,
    queue.parentSlug,
    queue.statusFilter,
    router,
    searchParamsKey,
  ]);

  const listFilters: OrderListFilters = {
    status: queue.courierFilter ? undefined : (queue.statusFilter ?? filters.status),
    search: debouncedSearch || undefined,
    source: filters.source,
    employee: filters.employee,
    district: filters.district,
    excludeDistrict: filters.excludeDistrict,
    excludeStatus: filters.excludeStatus,
    excludeSource: filters.excludeSource,
    excludeCourier: filters.excludeCourier,
    websiteStoreIds: filters.websiteStoreIds,
    utmProperty: filters.utmProperty,
    utmValue: filters.utmValue,
    recoveredFromIncomplete: isIncompleteQueue
      ? undefined
      : filters.recoveredFromIncomplete,
    paymentStatus: filters.paymentStatus,
    courier: queue.courierFilter?.provider ?? filters.courier,
    courierStatusSlug: queue.courierFilter?.slug ?? filters.courierStatusSlug,
    product: filters.product,
    productId: filters.productId,
    amountMin: filters.amountMin,
    amountMax: filters.amountMax,
    pathaoCity: filters.pathaoCity,
    pathaoZone: filters.pathaoZone,
    noteStatus: filters.noteStatus,
    dateRange: filters.dateRange,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    createdTimeFrom: filters.createdTimeFrom,
    createdTimeTo: filters.createdTimeTo,
    courierDateRange: filters.courierDateRange,
    courierDateFrom: filters.courierDateFrom,
    courierDateTo: filters.courierDateTo,
    courierTimeFrom: filters.courierTimeFrom,
    courierTimeTo: filters.courierTimeTo,
    staleHours: filters.staleHours,
    repeatCustomer: filters.repeatCustomer,
    outcome: filters.outcome,
    courierSubmitFailed: filters.courierSubmitFailed,
    followUpDue: queue.followUpDue,
    incompleteReason: isIncompleteQueue ? incompleteReason : undefined,
  };

  const { data, isLoading, summaryLoading, error } = useOrderRowsList(
    {
      ...listFilters,
      page,
      pageSize,
      sortBy: sort?.id ?? (isIncompleteQueue ? 'updatedAt' : undefined),
      sortDir: sort
        ? sort.desc
          ? 'desc'
          : 'asc'
        : isIncompleteQueue
          ? 'desc'
          : undefined,
    },
    listVersion,
    liveVersion,
  );

  usePageDataRefresh(() => {
    setListVersion((v) => v + 1);
  });

  React.useEffect(() => {
    function onRealtime(event: Event) {
      const payload = (event as CustomEvent<OrderRealtimePayload>).detail;
      if (!shouldRefreshOrderListForRealtime(queue, payload, filters.status)) {
        return;
      }
      // Drop the saved page so a status change or new order cannot stay on screen.
      invalidateOrderQueryCaches();
      setLiveVersion((v) => v + 1);
    }
    window.addEventListener(ORDERS_REALTIME_CHANGED, onRealtime);
    return () =>
      window.removeEventListener(ORDERS_REALTIME_CHANGED, onRealtime);
  }, [queue, filters.status]);

  const selectedRows = React.useMemo(
    () => (data?.items ?? []).filter((row) => selectedIds.has(row.id)),
    [data?.items, selectedIds],
  );

  const canShowStatusShortcuts = queue.bulkActions.includes('status_change');

  const shortcutFromStatus = React.useMemo(() => {
    if (selectedRows.length > 0) {
      const statuses = new Set(
        selectedRows
          .map((row) => String(row.status ?? '').trim().toLowerCase())
          .filter(Boolean),
      );
      if (statuses.size === 1) {
        return [...statuses][0] ?? '';
      }
    }
    return queue.statusFilter?.trim().toLowerCase() ?? '';
  }, [selectedRows, queue.statusFilter]);

  const frequentShortcuts = useStatusTransitionShortcuts(
    canShowStatusShortcuts ? shortcutFromStatus : '',
  );

  const salesSummary = React.useMemo(() => {
    if (!data?.summary.count) return null;
    return buildOrderSalesSummaryFromListSummary(data.summary);
  }, [data?.summary]);

  const summaryItems = [
    {
      id: 'count',
      label: isIncompleteQueue ? 'Incomplete in view' : 'Orders in view',
      value: data ? String(data.summary.count) : '—',
    },
    {
      id: 'amount',
      label: 'Total value',
      value: data ? formatCurrency(data.summary.totalAmount) : '—',
    },
    {
      id: 'selected',
      label: 'Selected',
      value: String(selectedIds.size),
    },
    {
      id: 'page',
      label: 'Page',
      value: data
        ? `${data.page} of ${Math.max(1, Math.ceil(data.total / data.pageSize))}`
        : '—',
    },
  ];

  function handleRefresh() {
    setListVersion((v) => v + 1);
  }
  const handleFollowUpSaved = React.useCallback(() => {
    setListVersion((v) => v + 1);
  }, []);

  function handlePageSizeChange(size: number) {
    setPageSize(clampCrmPageSize(size));
    setPage(1);
  }

  function handleClearFilters() {
    setSearch('');
    setFilters(EMPTY_FILTERS);
    setIncompleteReason(undefined);
    setPage(1);
  }

  function handleRemoveFilter(key: keyof OrderFilterValues) {
    setFilters((current) => {
      const next = { ...current, [key]: undefined };
      if (key === 'status') next.excludeStatus = undefined;
      if (key === 'source') next.excludeSource = undefined;
      if (key === 'courier') next.excludeCourier = undefined;
      if (key === 'district') next.excludeDistrict = undefined;
      if (key === 'utmProperty') next.utmValue = undefined;
      if (key === 'dateRange') {
        next.dateRange = 'all_time';
        next.dateFrom = undefined;
        next.dateTo = undefined;
        next.createdTimeFrom = undefined;
        next.createdTimeTo = undefined;
      }
      if (key === 'courierDateRange') {
        next.courierDateFrom = undefined;
        next.courierDateTo = undefined;
        next.courierTimeFrom = undefined;
        next.courierTimeTo = undefined;
      }
      return next;
    });
    setPage(1);
  }

  async function handleDeleteSelected() {
    setDeleting(true);
    try {
      const ids = [...selectedIds];
      if (ids.length > 1) {
        await run({
          title: 'Moving to recycle bin',
          items: ids,
          work: async (id) => {
            let result: Awaited<ReturnType<typeof incompleteOrdersApi.bulkDelete>>;
            try {
              result = await incompleteOrdersApi.bulkDelete([id]);
            } catch (error) {
              throw new BulkStopError(error instanceof Error ? error.message : 'Stopped');
            }
            if (result.deleted < 1) {
              throw new Error(result.skipped[0]?.reason || 'Not deleted');
            }
          },
        });
      } else {
        const result = await incompleteOrdersApi.bulkDelete(ids);
        if (result.deleted > 0) {
          toast.success(
            `${result.deleted} incomplete order${result.deleted === 1 ? '' : 's'} moved to the recycle bin`,
          );
        }
        if (result.skipped.length > 0) {
          toast.error(
            `${result.skipped.length} not deleted: ${[...new Set(result.skipped.map((s) => s.reason))].join(', ')}`,
          );
        }
      }
      setSelectedIds(new Set());
      setConfirmDeleteOpen(false);
      requestOrderNavCountsRefresh();
      handleRefresh();
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : 'Delete failed.',
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleSaveNote(note: string) {
    if (!noteRow) return;
    await updateNote(noteRow.id, note);
    handleRefresh();
  }

  return (
    <PageShell
      title="Orders"
      description="Manage orders, queues, and fulfillment workflows."
      breadcrumbs={createOrdersListBreadcrumbs(queue.title)}
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <CrmSummaryStrip items={summaryItems} loading={isLoading || summaryLoading} />

        {isIncompleteQueue && !incompleteReason ? (
          <IncompleteOrdersPanel
            reason={incompleteReason}
            onReasonChange={(next) => {
              setIncompleteReason(next);
              setSelectedIds(new Set());
              setPage(1);
            }}
            refreshKey={listVersion}
            onSynced={handleRefresh}
          />
        ) : null}

        {queue.showGroupByStatus ? (
          <OrderGroupByStatus
            activeStatus={filters.status}
            onStatusSelect={(slug) => {
              setFilters((current) => ({
                ...current,
                status: current.status === slug ? undefined : slug,
                excludeStatus: undefined,
              }));
              setPage(1);
            }}
          />
        ) : null}

        {queue.parentSlug ? (
          <OrderQueueTabs parentSlug={queue.parentSlug} parentHref={queue.href} />
        ) : null}

        {queue.showFilterPanel ? (
          <OrderListToolbar
            search={search}
            onSearchChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            filters={filters}
            onFiltersChange={(next) => {
              setFilters(next);
              setPage(1);
            }}
            onClearFilters={handleClearFilters}
            onRemoveFilter={handleRemoveFilter}
            hideStatusFilter={Boolean(queue.statusFilter)}
            hideRecoveredFilter={isIncompleteQueue}
            onOpenAgentSummary={
              AGENT_SUMMARY_AVAILABLE && !isIncompleteQueue
                ? () => setAgentSummaryOpen(true)
                : undefined
            }
            onApplySavedView={(nextFilters, savedSearch) => {
              setFilters(nextFilters);
              if (savedSearch !== undefined) {
                setSearch(savedSearch);
              }
              setPage(1);
            }}
            trailing={
              queue.statusFilter && queue.bulkActions.includes('scan_move') ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-8"
                  variant={scanOpen ? 'secondary' : 'default'}
                  onClick={() => setScanOpen(true)}
                >
                  <ScanLine className="size-3.5" />
                  Scan
                </Button>
              ) : null
            }
          />
        ) : null}

        {scanOpen && queue.statusFilter ? (
          <OrderScanTable
            sourceStatus={queue.statusFilter}
            actionIds={queue.bulkActions.filter((id) => id !== 'scan_move')}
            hiddenActionIds={
              isIncompleteQueue ? INCOMPLETE_HIDDEN_BULK_ACTIONS : undefined
            }
            onClose={() => setScanOpen(false)}
            onChanged={handleRefresh}
          />
        ) : null}

        <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-visible')}>
          <OrderSelectionBar
            selectedCount={selectedIds.size}
            selectedOrderIds={[...selectedIds]}
            selectedRows={selectedRows}
            actionIds={queue.bulkActions.filter((id) => id !== 'scan_move')}
            hiddenActionIds={
              isIncompleteQueue ? INCOMPLETE_HIDDEN_BULK_ACTIONS : undefined
            }
            openStatusShortcut={openStatusShortcut}
            onOpenStatusShortcutConsumed={clearOpenStatusShortcut}
            onClearSelection={() => setSelectedIds(new Set())}
            onSuccess={() => {
              setSelectedIds(new Set());
              handleRefresh();
            }}
            extraActions={
              canDeleteIncomplete ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </Button>
              ) : null
            }
          />
          <CardContent className={cn('p-0', ORDER_SECTION_BODY_CLASS)}>
            {error ? (
              <p className="px-4 py-8 text-center text-sm text-destructive">
                {error}
              </p>
            ) : !isLoading && data && data.items.length === 0 ? (
              <div className="flex flex-col items-center gap-4 px-4 py-8">
                <EmptyState
                  title="No orders match this view"
                  description="Try adjusting filters or search, or switch to another queue."
                />
                {queue.showFilterPanel ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearFilters}
                  >
                    Clear filters
                  </Button>
                ) : null}
              </div>
            ) : (
              <OrderDataTable
                rows={data?.items ?? []}
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                isLoading={isLoading}
                totalsPending={summaryLoading}
                page={page}
                pageSize={pageSize}
                total={data?.total}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageChange={setPage}
                onPageSizeChange={handlePageSizeChange}
                showPagination={Boolean(data)}
                showLandingUrl={isIncompleteQueue}
                sort={sort}
                onSortChange={setSort}
                search={search}
                onSearchChange={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
                onNoteClick={setNoteRow}
                onFollowUpSaved={handleFollowUpSaved}
                metaTrailingSlot={
                  canShowStatusShortcuts &&
                  shortcutFromStatus &&
                  !frequentShortcuts.loading &&
                  frequentShortcuts.items.length > 0 ? (
                    <StatusTransitionShortcuts
                      fromStatus={shortcutFromStatus}
                      items={frequentShortcuts.items}
                      className="border-0 bg-transparent px-0 py-0"
                      onPick={(status) => {
                        if (selectedIds.size === 0) {
                          toast.error('Select at least one order');
                          return;
                        }
                        setOpenStatusShortcut(status);
                      }}
                    />
                  ) : null
                }
              />
            )}
          </CardContent>
        </Card>

        {queue.showSalesSummary &&
        salesSummary &&
        data &&
        data.summary.count > 0 ? (
          <OrderSalesSummaryPanel summary={salesSummary} />
        ) : null}
      </div>

      <OrderNoteModal
        open={Boolean(noteRow)}
        onOpenChange={(open) => !open && setNoteRow(null)}
        orderId={noteRow?.id ?? ''}
        orderNumber={noteRow?.orderNumber ?? ''}
        onSave={handleSaveNote}
      />

      {AGENT_SUMMARY_AVAILABLE ? (
        <OrderAgentSummaryDialog
          open={agentSummaryOpen}
          onOpenChange={setAgentSummaryOpen}
          query={listFilters}
          canDrillStatus={!queue.statusFilter}
          onDrill={({ employee, status }) => {
            setFilters((current) => ({
              ...current,
              employee,
              ...(status ? { status, excludeStatus: undefined } : {}),
            }));
            setPage(1);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title={`Delete ${selectedIds.size} incomplete order${selectedIds.size === 1 ? '' : 's'}?`}
        description="They move to the recycle bin and can be restored from there. Only Incomplete orders are deleted."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDeleteSelected}
      />
    </PageShell>
  );
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = React.useState(value);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
