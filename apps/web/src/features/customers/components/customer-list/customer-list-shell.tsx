'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { CustomerListItem, CustomerListQuery, CustomerStatus } from '@laam/types';
import { toast } from 'sonner';

import { EmptyState } from '@/components/layout/empty-state';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { customersApi } from '@/features/customers/api/customers-api';
import {
  CUSTOMER_URL_FIELDS,
  customerFiltersFromParams,
} from '@/features/customers/lib/customer-list-url';
import { syncFilterUrl } from '@/lib/url-filters';
import { CustomerDataTable } from '@/features/customers/components/customer-list/customer-data-table';
import {
  emptyCustomerFilters,
  filtersToQuery,
  removeCustomerFilter,
  type CustomerFilterValues,
} from '@/features/customers/components/customer-list/customer-filter-panel';
import { CustomerAgentSummaryDialog } from '@/features/customers/components/customer-list/customer-agent-summary-dialog';
import { CustomerListToolbar } from '@/features/customers/components/customer-list/customer-list-toolbar';
import { CustomerNoteModal } from '@/features/customers/components/customer-list/modals/customer-note-modal';
import { CustomerSegmentChips } from '@/features/customers/components/customer-list/customer-segment-chips';
import { CustomerSelectionBar } from '@/features/customers/components/customer-list/customer-selection-bar';
import { useCustomerMutations } from '@/features/customers/hooks/use-customer-mutations';
import { useCustomersList } from '@/features/customers/hooks/use-customers-list';
import { usePageDataRefresh } from '@/lib/page-data-refresh';
import { cn } from '@/lib/utils';
import { CRM_PAGE_SIZE_OPTIONS } from '@/components/data-table/page-size-options';
import { Settings2 } from 'lucide-react';
import Link from 'next/link';

const PAGE_SIZE_OPTIONS = [...CRM_PAGE_SIZE_OPTIONS];
const AGENT_SUMMARY_AVAILABLE = process.env.NEXT_PUBLIC_USE_API === 'true';

export function CustomerListShell() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { updateCustomer } = useCustomerMutations();

  const [search, setSearch] = React.useState(searchParams.get('search') ?? '');
  const [page, setPage] = React.useState(Number(searchParams.get('page') ?? 1));
  const [pageSize, setPageSize] = React.useState(Number(searchParams.get('pageSize') ?? 10));
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [listVersion, setListVersion] = React.useState(0);
  const [noteTarget, setNoteTarget] = React.useState<CustomerListItem | null>(null);
  const [agentSummaryOpen, setAgentSummaryOpen] = React.useState(false);
  const [filters, setFilters] = React.useState<CustomerFilterValues>(() =>
    customerFiltersFromParams(searchParams),
  );
  const urlHydrated = React.useRef(false);
  const urlSigRef = React.useRef('');

  const segment = searchParams.get('segment') ?? 'all';
  const statusFilter = searchParams.get('status') ?? '';
  const debouncedSearch = useDebouncedValue(search, 300);
  const searchParamsKey = searchParams.toString();
  const filterQuery = filtersToQuery(filters);
  const listQuery: CustomerListQuery = {
    segment: segment === 'all' ? undefined : segment,
    status: statusFilter || undefined,
    search: debouncedSearch || undefined,
    page,
    pageSize,
    ...filterQuery,
  };

  React.useEffect(() => {
    syncFilterUrl({
      hydrated: urlHydrated,
      localSigRef: urlSigRef,
      searchParamsKey,
      pathname,
      router,
      fields: CUSTOMER_URL_FIELDS,
      values: filters,
      defaults: emptyCustomerFilters() as Record<string, unknown>,
      applyParsed: () => {
        setFilters(customerFiltersFromParams(new URLSearchParams(searchParamsKey)));
      },
      writeExtra: (params) => {
        if (debouncedSearch) params.set('search', debouncedSearch);
        else params.delete('search');
        params.set('page', String(page));
        params.set('pageSize', String(pageSize));
        if (segment && segment !== 'all') params.set('segment', segment);
        else params.delete('segment');
      },
    });
  }, [
    debouncedSearch,
    filters,
    page,
    pageSize,
    pathname,
    router,
    searchParamsKey,
    segment,
  ]);

  const { data, isLoading, error } = useCustomersList(listQuery, listVersion);

  usePageDataRefresh(() => {
    setListVersion((v) => v + 1);
  });

  const selectedRows = React.useMemo(
    () => (data?.items ?? []).filter((row) => selectedIds.has(row.id)),
    [data?.items, selectedIds],
  );

  function handleRefresh() {
    setListVersion((v) => v + 1);
  }

  function handleClearFilters() {
    setSearch('');
    setFilters(emptyCustomerFilters());
    setPage(1);
  }

  function handleRemoveFilter(key: keyof CustomerFilterValues) {
    setFilters((current) => removeCustomerFilter(current, key));
    setPage(1);
  }

  async function handleExportView(
    format: import('@/lib/export-csv').TableExportFormat,
    brand: import('@/lib/export-csv').ReportBrand,
  ) {
    try {
      await customersApi.exportCustomers(
        {
          segment: segment === 'all' ? undefined : segment,
          status: statusFilter || undefined,
          search: debouncedSearch || undefined,
          page: 1,
          pageSize: 5000,
          ...filterQuery,
        },
        { format, brand },
      );
      toast.success(
        format === 'pdf'
          ? 'Print dialog opened — choose Save as PDF'
          : `${format.toUpperCase()} export started`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Export failed');
    }
  }

  async function handleNoteSave(note: string) {
    if (!noteTarget) return;
    await updateCustomer(noteTarget.id, { notes: note });
    handleRefresh();
  }

  async function handleStatusChange(row: CustomerListItem, status: CustomerStatus) {
    await updateCustomer(row.id, { status });
    handleRefresh();
  }

  async function handleTagsChange(row: CustomerListItem, tags: string[]) {
    await updateCustomer(row.id, { tags });
    handleRefresh();
  }

  function handleFollowUpSaved(_row: CustomerListItem, _followUpDue: string) {
    handleRefresh();
  }

  return (
    <PageShell
      title="Customers"
      description="Everyday modhu & khejur buyers — mobile-first list with orders and courier score."
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        {data?.statuses?.length ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Statuses</p>
              <Button type="button" size="sm" variant="ghost" className="h-7 px-2" asChild>
                <Link href="/dashboard/settings/customer-statuses">
                  <Settings2 className="size-3.5" />
                  Manage
                </Link>
              </Button>
            </div>
            <CustomerSegmentChips
              segments={data.statuses}
              activeId={statusFilter || '__none__'}
              mode="status"
            />
          </div>
        ) : null}

        {data?.tags?.length ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Tags</p>
              <Button type="button" size="sm" variant="ghost" className="h-7 px-2" asChild>
                <Link href="/dashboard/settings/customer-statuses">
                  <Settings2 className="size-3.5" />
                  Manage
                </Link>
              </Button>
            </div>
            <CustomerSegmentChips
              segments={data.tags}
              activeId={filters.customerTag ?? ''}
              mode="tag"
              onSelect={(tag) => {
                setFilters((current) => ({
                  ...current,
                  customerTag: tag || undefined,
                }));
                setPage(1);
              }}
            />
          </div>
        ) : null}

        {data?.purchaseSegments?.length ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Purchase segments
              </p>
              <Button type="button" size="sm" variant="ghost" className="h-7 px-2" asChild>
                <Link href="/dashboard/settings/customer-purchase-segments">
                  <Settings2 className="size-3.5" />
                  Manage
                </Link>
              </Button>
            </div>
            <CustomerSegmentChips
              segments={[
                {
                  id: 'all',
                  label: 'All',
                  count: data.segments.find((s) => s.id === 'all')?.count ?? 0,
                },
                ...data.purchaseSegments,
              ]}
              activeId={segment}
              mode="segment"
            />
          </div>
        ) : null}

        <CustomerListToolbar
          search={search}
          onSearchChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          filters={filters}
          onClearFilters={handleClearFilters}
          onRemoveFilter={handleRemoveFilter}
          onFiltersChange={(next) => {
            setFilters(next);
            setPage(1);
          }}
          onExport={(format, brand) => void handleExportView(format, brand)}
          onOpenAgentSummary={
            AGENT_SUMMARY_AVAILABLE ? () => setAgentSummaryOpen(true) : undefined
          }
        />

        <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-visible')}>
          <CustomerSelectionBar
            selectedCount={selectedIds.size}
            selectedCustomerIds={[...selectedIds]}
            selectedRows={selectedRows}
            onClearSelection={() => setSelectedIds(new Set())}
            onSuccess={() => {
              setSelectedIds(new Set());
              handleRefresh();
            }}
          />
          <CardContent className={cn('p-0', ORDER_SECTION_BODY_CLASS)}>
            {error ? (
              <p className="px-4 py-8 text-center text-sm text-destructive">{error}</p>
            ) : !isLoading && data && data.items.length === 0 ? (
              <div className="flex flex-col items-center gap-4 px-4 py-8">
                <EmptyState
                  title="No customers in this segment"
                  description="Try another segment chip or clear your search."
                />
                <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
                  Reset filters
                </Button>
              </div>
            ) : (
              <CustomerDataTable
                rows={data?.items ?? []}
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                isLoading={isLoading}
                page={page}
                pageSize={pageSize}
                total={data?.total}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                showPagination={Boolean(data)}
                onNoteClick={setNoteTarget}
                statusOptions={data?.statuses ?? []}
                onStatusChange={handleStatusChange}
                onTagsChange={handleTagsChange}
                onFollowUpSaved={handleFollowUpSaved}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {AGENT_SUMMARY_AVAILABLE ? (
        <CustomerAgentSummaryDialog
          open={agentSummaryOpen}
          onOpenChange={setAgentSummaryOpen}
          query={listQuery}
          onDrill={({ employee, status, tag, dateBasis, dateFrom, dateTo }) => {
            setFilters((current) => ({
              ...current,
              employee,
              customerTag: tag ?? current.customerTag,
              ...(dateBasis === 'created'
                ? { createdFrom: dateFrom, createdTo: dateTo }
                : { orderDateFrom: dateFrom, orderDateTo: dateTo }),
            }));
            const params = new URLSearchParams(searchParams.toString());
            if (status) params.set('status', status);
            params.set('page', '1');
            router.replace(`${pathname}?${params.toString()}`, { scroll: false });
            setPage(1);
          }}
        />
      ) : null}

      <CustomerNoteModal
        open={Boolean(noteTarget)}
        onOpenChange={(open) => !open && setNoteTarget(null)}
        customerId={noteTarget?.id ?? ''}
        customerName={noteTarget?.name ?? ''}
        customerNumber={noteTarget?.customerNumber}
        onSave={handleNoteSave}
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
