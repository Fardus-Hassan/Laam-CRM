'use client';

import * as React from 'react';
import Link from 'next/link';
import type { CustomerDetail, OrderDetail } from '@laam/types';
import {
  ArrowLeft,
  Copy,
  MessageCircle,
  MessageSquare,
  Phone,
  ShoppingBag,
} from 'lucide-react';
import { toast } from 'sonner';

import { StatusBadge } from '@/components/dashboard/status-badge';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormTextarea } from '@/components/form/form-textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { siteConfig } from '@/config/site';
import { CustomerCourierNetworkPanel } from '@/features/customers/components/customer-courier-network-panel';
import {
  ORDER_DETAIL_SIDEBAR_GRID_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
  ORDER_STICKY_TOP_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { EditableSectionCard } from '@/features/orders/components/shared/editable-section-card';
import { ordersApi } from '@/features/orders/api/orders-api';
import { placeClickToCall } from '@/features/orders/lib/place-click-to-call';
import { CustomerTimeline } from '@/features/customers/components/customer-timeline';
import { CustomerFollowUpControl } from '@/features/customers/components/shared/customer-follow-up-control';
import { CustomerStatusBadge } from '@/features/customers/components/shared/customer-status-badge';
import { CustomerSmsDialog } from '@/features/customers/components/shared/customer-sms-dialog';
import { CustomerStatusDialog } from '@/features/customers/components/shared/customer-status-dialog';
import { CustomerTagsEditor } from '@/features/customers/components/shared/customer-tags-editor';
import { formatCustomerDate } from '@/features/customers/components/customer-list/customer-table-columns';
import { useCustomerDetailMutations } from '@/features/customers/hooks/use-customer-mutations';
import { customerCreateOrderHref } from '@/features/customers/lib/customer-create-order-href';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const CARD = 'gap-0 py-0 shadow-none';
const DETAIL_PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

type CustomerDetailViewProps = {
  customer: CustomerDetail;
  onCustomerUpdated?: (customer: CustomerDetail) => void;
};

function present(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function CustomerDetailView({
  customer: initial,
  onCustomerUpdated,
}: CustomerDetailViewProps) {
  const [customer, setCustomer] = React.useState(initial);
  const [notesDraft, setNotesDraft] = React.useState(initial.notes ?? '');
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [smsOpen, setSmsOpen] = React.useState(false);

  const handleUpdated = React.useCallback(
    (updated: CustomerDetail) => {
      setCustomer(updated);
      setNotesDraft(updated.notes ?? '');
      onCustomerUpdated?.(updated);
    },
    [onCustomerUpdated],
  );

  const { saveNotes, changeStatus, saveTags, isLoading } = useCustomerDetailMutations(
    customer.id,
    (updated) => {
      if (updated) handleUpdated(updated);
    },
  );

  React.useEffect(() => {
    setCustomer(initial);
    setNotesDraft(initial.notes ?? '');
  }, [initial]);

  const phoneDigits = customer.phone.replace(/\D/g, '');
  const newOrderHref = customerCreateOrderHref(customer.phone);
  const failedCount = customer.failedCount ?? customer.courierScore.failed;

  const infoFields: Array<{ label: string; value: React.ReactNode; wide?: boolean }> = [
    { label: 'Name', value: customer.name },
    { label: 'Customer ID', value: customer.customerNumber },
    { label: 'Mobile', value: <span className="tabular-nums">{customer.phone}</span> },
  ];
  const altMobile = present(customer.altMobile);
  if (altMobile) infoFields.push({ label: 'Alt mobile', value: altMobile });
  const email = present(customer.email);
  if (email) infoFields.push({ label: 'Email', value: email });
  const area = present(customer.area);
  if (area) infoFields.push({ label: 'Area', value: area });
  const district = present(customer.district);
  if (district) infoFields.push({ label: 'District', value: district });
  const address = present(customer.address);
  if (address) infoFields.push({ label: 'Address', value: address, wide: true });
  const source = present(customer.source);
  if (source) infoFields.push({ label: 'Source', value: source });
  const agent = present(customer.assignedAgentName);
  if (agent) infoFields.push({ label: 'Agent', value: agent });
  infoFields.push({
    label: 'Status',
    value: <CustomerStatusBadge status={customer.status} label={customer.statusLabel} />,
  });
  infoFields.push({ label: 'Joined', value: formatCustomerDate(customer.createdAt) });
  if (customer.firstOrderAt) {
    infoFields.push({ label: 'First order', value: formatCustomerDate(customer.firstOrderAt) });
  }
  if (customer.lastOrderAt) {
    infoFields.push({ label: 'Last order', value: formatCustomerDate(customer.lastOrderAt) });
  }
  if (customer.hasFollowUp && customer.followUpDue) {
    infoFields.push({ label: 'Follow-up', value: formatCustomerDate(customer.followUpDue) });
  }

  return (
    <PageShell
      title={customer.name}
      description={`Customer ${customer.customerNumber}`}
      breadcrumbs={[
        { label: 'Dashboard', href: siteConfig.dashboardRoute },
        { label: 'Customers', href: '/dashboard/customers' },
        { label: customer.customerNumber },
      ]}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/dashboard/customers">
              <ArrowLeft className="size-4" />
              Back
            </Link>
          </Button>
          <Button type="button" size="sm" asChild>
            <Link href={newOrderHref}>
              <ShoppingBag className="size-4" />
              New order
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!phoneDigits}
            onClick={() => {
              void placeClickToCall({ phoneNumber: customer.phone });
            }}
          >
            <Phone className="size-4" />
            Call
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setSmsOpen(true)}>
            <MessageSquare className="size-4" />
            SMS
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              window.open(`https://wa.me/${phoneDigits}`, '_blank', 'noopener,noreferrer')
            }
          >
            <MessageCircle className="size-4" />
            WhatsApp
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(customer.phone);
              toast.success('Phone copied');
            }}
          >
            <Copy className="size-4" />
            Copy
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="ml-auto"
            onClick={() => setStatusOpen(true)}
          >
            Change status
          </Button>
        </div>

        <div className={cn('grid items-start gap-3', ORDER_DETAIL_SIDEBAR_GRID_CLASS)}>
          <div className="min-w-0 space-y-3">
            <Card className={CARD}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm font-semibold">Customer Info</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                  {infoFields.map((field) => (
                    <Field key={field.label} label={field.label} className={field.wide ? 'sm:col-span-2 lg:col-span-3' : undefined}>
                      {field.value}
                    </Field>
                  ))}
                </dl>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <StatTile label="Orders" value={String(customer.orderCount)} />
                  <StatTile label="Delivered" value={String(customer.deliveredCount)} tone="primary" />
                  <StatTile label="Failed" value={String(failedCount)} />
                  <StatTile label="Total spent" value={formatCurrency(customer.totalSpent)} />
                </div>

                <div className="border-t border-border/60 pt-2">
                  <p className="mb-1.5 text-xs text-muted-foreground">Tags</p>
                  <CustomerTagsEditor
                    tags={customer.tags}
                    disabled={isLoading}
                    onSave={async (tags) => {
                      await saveTags(tags);
                    }}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="grid items-start gap-3 lg:grid-cols-2">
              <CustomerOrdersPanel phone={customer.phone} newOrderHref={newOrderHref} />
              <CustomerTimeline
                customerId={customer.id}
                phone={customer.phone}
                refreshKey={`${customer.activities[0]?.id ?? ''}:${customer.activities.length}`}
              />
            </div>

            <EditableSectionCard
              title="Notes"
              editContent={
                <FormField label="Internal note">
                  <FormTextarea
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                  />
                </FormField>
              }
              onSave={async () => {
                await saveNotes(notesDraft);
              }}
              onCancel={() => setNotesDraft(customer.notes ?? '')}
            >
              {customer.notes?.trim() ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {customer.notes}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">No internal notes yet.</p>
              )}
            </EditableSectionCard>
          </div>

          <aside className="min-w-0 w-full self-start">
            <div className={cn('flex w-full flex-col gap-3 xl:sticky xl:z-20', ORDER_STICKY_TOP_CLASS)}>
              <CustomerFollowUpControl
                variant="panel"
                className="w-full"
                customerId={customer.id}
                customerName={customer.name}
                followUpDue={customer.followUpDue}
                hasFollowUp={customer.hasFollowUp}
                assignedAgentName={customer.assignedAgentName}
                onSaved={(followUpDue) => {
                  handleUpdated({
                    ...customer,
                    hasFollowUp: true,
                    followUpDue,
                  });
                  onCustomerUpdated?.({
                    ...customer,
                    hasFollowUp: true,
                    followUpDue,
                  });
                }}
              />

              <Card className={CARD}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm font-semibold">Courier network</CardTitle>
                </CardHeader>
                <CardContent className={ORDER_SECTION_BODY_CLASS}>
                  <CustomerCourierNetworkPanel
                    phone={customer.phone}
                    shopOrders={customer.orderCount}
                    shopDelivered={customer.deliveredCount}
                  />
                </CardContent>
              </Card>

              <div className="flex flex-col gap-1.5">
                <Button type="button" size="sm" variant="outline" className="w-full justify-start" asChild>
                  <Link href={`/dashboard/orders?search=${encodeURIComponent(customer.phone)}`}>
                    All orders for this phone
                  </Link>
                </Button>
                <Button type="button" size="sm" variant="outline" className="w-full justify-start" asChild>
                  <Link href={`/dashboard/followups?search=${encodeURIComponent(customer.phone)}`}>
                    Open follow-ups queue
                  </Link>
                </Button>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <CustomerSmsDialog open={smsOpen} onOpenChange={setSmsOpen} customer={customer} />
      <CustomerStatusDialog
        open={statusOpen}
        onOpenChange={setStatusOpen}
        customerName={customer.name}
        currentStatus={customer.status}
        onSelect={changeStatus}
      />
    </PageShell>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium text-foreground">{children}</dd>
    </div>
  );
}

function StatTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'primary';
}) {
  return (
    <div
      className={cn(
        'rounded-md border border-border/70 bg-muted/25 px-2.5 py-1.5',
        tone === 'primary' && 'border-primary/25 bg-primary/5',
      )}
    >
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn('text-sm font-semibold tabular-nums', tone === 'primary' && 'text-primary')}>
        {value}
      </p>
    </div>
  );
}

function orderItemsLabel(order: OrderDetail): string {
  const lines = order.lineItems ?? [];
  if (lines.length === 0) return 'No items';
  return lines
    .map((line) => {
      const name = line.variationLabel
        ? `${line.productName} (${line.variationLabel})`
        : line.productName;
      return `${name} ×${line.quantity}`;
    })
    .join(' · ');
}

function CustomerOrdersPanel({
  phone,
  newOrderHref,
}: {
  phone: string;
  newOrderHref: string;
}) {
  const [orders, setOrders] = React.useState<OrderDetail[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPage(1);
    void ordersApi
      .getOrdersByPhone(phone)
      .then((items) => {
        if (!cancelled) setOrders(items);
      })
      .catch(() => {
        if (!cancelled) setOrders([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [phone]);

  const totalPages = Math.max(1, Math.ceil(orders.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageOrders = orders.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <Card className={CARD}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            Orders
            {!loading ? (
              <Badge variant="secondary" className="font-normal tabular-nums">
                {orders.length}
              </Badge>
            ) : null}
          </CardTitle>
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href={newOrderHref}>New</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-1.5 rounded-md border border-border/60 px-3 py-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-3/4" />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="px-3 py-5 text-center">
            <p className="text-sm text-muted-foreground">No orders for this number yet.</p>
            <Button type="button" size="sm" className="mt-3" asChild>
              <Link href={newOrderHref}>Create first order</Link>
            </Button>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border/60">
              {pageOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/dashboard/orders/${order.orderNumber}`}
                    className="block px-3 py-2 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold tabular-nums text-primary">
                            {order.orderNumber}
                          </span>
                          <StatusBadge status={order.status} kind="order" className="w-fit shrink-0" />
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {orderItemsLabel(order)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums">{formatCurrency(order.amount)}</p>
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          {formatDateTime(order.createdAt)}
                        </p>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <CrmDataTablePagination
              page={safePage}
              pageSize={pageSize}
              total={orders.length}
              pageSizeOptions={DETAIL_PAGE_SIZE_OPTIONS}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}
