'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { OrderListRow } from '@laam/types';
import {
  Check,
  CheckCheck,
  Eye,
  Lock,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Phone,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  DataTableCopyableText,
  DataTableCourierStats,
  DataTableMoneySummary,
  DataTablePersonCell,
  DataTableProductList,
  LabeledSection,
  TruncatedText,
} from '@/components/data-table/cells';
import type { CrmRowContext } from '@/components/data-table';
import { crmRowSerialNumber } from '@/components/data-table/use-crm-data-table';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { FormPhoneInput } from '@/components/form/form-phone-input';
import { Button } from '@/components/ui/button';
import { OrderEmployeeTouchesCell } from '@/features/orders/components/order-list/order-employee-touches-cell';
import { placeClickToCall } from '@/features/orders/lib/place-click-to-call';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Checkbox } from '@/components/ui/checkbox';
import { ORDER_SOURCE_LABELS } from '@/features/orders/config/order-status';
import { CourierConsignmentInline } from '@/features/orders/components/order-list/courier-consignment-inline';
import { IncompleteReasonBadge } from '@/features/orders/components/order-list/incomplete-reason-badge';
import { useOrderViewers } from '@/features/orders/hooks/use-order-presence-map';
import { RecoveredBadge } from '@/features/orders/components/order-list/recovered-badge';
import { OrderDateStack } from '@/features/orders/components/order-list/order-date-stack';
import { OrderAgeBadge } from '@/features/orders/components/shared/order-age-badge';
import { OrderFollowUpControl } from '@/features/orders/components/shared/order-follow-up-control';
import { cn } from '@/lib/utils';
type OrderTableMobileCardProps = {
  row: OrderListRow;
  ctx: CrmRowContext<OrderListRow>;
  onNoteClick?: (row: OrderListRow) => void;
  onFollowUpSaved?: (orderId: string, followUpDueAt: string) => void;
  onSmsClick?: (row: OrderListRow) => void;
};

export function OrderTableMobileCard({
  row,
  ctx,
  onNoteClick,
  onFollowUpSaved,
  onSmsClick,
}: OrderTableMobileCardProps) {
  const router = useRouter();
  const phoneDigits = row.customerPhone.replace(/\D/g, '');
  const submitFailed = Boolean(row.courierSubmitFailed);
  const viewers = useOrderViewers(row.id);
  const viewingLabel =
    viewers.length === 0
      ? ''
      : viewers.length === 1
        ? `${viewers[0]!.name} is viewing this order`
        : `${viewers.map((v) => v.name).join(', ')} are viewing this order`;
  const courierInline =
    row.courierProvider || row.courierStatus || row.courierConsignmentId ? (
      <CourierConsignmentInline
        orderId={row.id}
        orderNumber={row.orderNumber}
        provider={row.courierProvider}
        consignmentId={row.courierConsignmentId}
        courierStatus={row.courierStatus}
        customerPhone={row.customerPhone}
      />
    ) : undefined;

  return (
    <div
      onClick={(event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (
          target.closest(
            'a, button, input, textarea, select, label, [role="button"], [role="checkbox"], [data-no-row-click]',
          )
        ) {
          return;
        }
        if (row.orderNumber) router.push(`/dashboard/orders/${row.orderNumber}`);
      }}
      className={cn(
        'cursor-pointer divide-y divide-border/60 transition-colors hover:bg-[color-mix(in_oklab,var(--brand-accent,#E8B931)_18%,var(--card))]',
        submitFailed &&
          'rounded-md border border-[color-mix(in_oklab,var(--brand-accent,#E8B931)_45%,transparent)] bg-[color-mix(in_oklab,var(--brand-accent,#E8B931)_12%,var(--card))]',
      )}
      title={
        submitFailed
          ? row.courierSubmitError
            ? `Courier submit failed: ${row.courierSubmitError}`
            : 'Courier submit failed'
          : undefined
      }
    >
      <header className="flex items-start gap-3 p-4">
        <div className="flex flex-col items-center gap-1 pt-0.5">
          <Checkbox
            checked={ctx.isSelected}
            onCheckedChange={(value) => ctx.toggleSelected(Boolean(value))}
            aria-label={`Select order ${row.orderNumber}`}
          />
          <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
            {crmRowSerialNumber(
              ctx.row.index,
              ctx.table.getState().pagination.pageIndex,
              ctx.table.getState().pagination.pageSize,
            )}
          </span>
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {row.incompleteReason ? (
              <IncompleteReasonBadge
                reason={row.incompleteReason}
                externalStatus={row.externalStatus}
              />
            ) : (
              <StatusBadge status={row.status} kind="order" />
            )}
            {row.recoveredFromIncomplete ? <RecoveredBadge /> : null}
            <OrderAgeBadge createdAt={row.createdAt} status={row.status} />
            <Link
              href={`/dashboard/orders/${row.orderNumber}`}
              className="text-base font-semibold text-primary hover:underline"
            >
              {row.orderNumber}
            </Link>
            {viewers.length > 0 ? (
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex size-4 items-center justify-center text-sky-600 dark:text-sky-400"
                      aria-label={viewingLabel}
                    >
                      <Eye className="size-3.5" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-[240px] text-xs">
                    {viewingLabel}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : null}
            {row.memberEngagement === 'edited' ? (
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex size-4 items-center justify-center text-emerald-600 dark:text-emerald-400"
                      aria-label="A member made changes on this order"
                    >
                      <CheckCheck className="size-3.5" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-[240px] text-xs">
                    A member made changes on this order
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : row.memberEngagement === 'opened' ? (
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex size-4 items-center justify-center text-muted-foreground"
                      aria-label="A member opened this order (no changes saved)"
                    >
                      <Check className="size-3.5" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-[240px] text-xs">
                    A member opened this order (no changes saved)
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : null}
            {row.courierConsignmentId ? (
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex size-4 items-center justify-center text-muted-foreground"
                      aria-label="With courier, cannot edit"
                    >
                      <Lock className="size-3.5" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-[220px] text-xs">
                    With the courier. This order can no longer be edited.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2"
              asChild
            >
              <a href={`tel:${phoneDigits}`}>
                <Phone className="size-3.5" />
                Call
              </a>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2"
              onClick={() => {
                window.open(
                  `https://wa.me/${phoneDigits}`,
                  '_blank',
                  'noopener,noreferrer',
                );
              }}
            >
              <MessageCircle className="size-3.5" />
              WhatsApp
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={
                row.hasNote
                  ? 'h-7 px-2 text-primary'
                  : 'h-7 px-2 text-muted-foreground'
              }
              onClick={() => onNoteClick?.(row)}
            >
              {row.hasNote ? (
                <MessageSquare className="size-3.5" />
              ) : (
                <MessageSquarePlus className="size-3.5" />
              )}
              Note
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2"
              onClick={() => {
                void navigator.clipboard.writeText(row.customerPhone);
                toast.success('Phone copied');
              }}
            >
              Copy
            </Button>
          </div>
        </div>
      </header>

      <div className="space-y-4 p-4">
        <LabeledSection title="Customer">
          <DataTablePersonCell
            compact
            name={row.customerName}
            sourceLabel={ORDER_SOURCE_LABELS[row.source]}
            phoneSlot={
              <div className="flex flex-wrap items-center gap-1">
                <FormPhoneInput
                  value={row.customerPhone}
                  readOnly
                  layout="inline"
                  showCopy
                  showSms
                  onSms={onSmsClick ? () => onSmsClick(row) : undefined}
                  showCall
                  onCall={() =>
                    placeClickToCall({
                      phoneNumber: row.customerPhone,
                      orderId: row.id,
                    })
                  }
                  showWhatsapp
                  className="pointer-events-auto h-8"
                />
                <OrderFollowUpControl
                  orderId={row.id}
                  orderNumber={row.orderNumber}
                  followUpDueAt={row.followUpDueAt}
                  followUpSetAt={row.followUpSetAt}
                  onSaved={(followUpDueAt) =>
                    onFollowUpSaved?.(row.id, followUpDueAt)
                  }
                />
              </div>
            }
          />
        </LabeledSection>

        <LabeledSection title="Products">
          <DataTableProductList
            orderNumber={row.orderNumber}
            orderHref={`/dashboard/orders/${row.orderNumber}`}
            products={row.products}
          />
        </LabeledSection>

        <LabeledSection title="Summary">
          <DataTableMoneySummary
            subtotal={row.subtotal}
            discount={row.discount}
            paid={row.paid}
            due={row.due}
          />
        </LabeledSection>

        {row.courier || row.courierShop ? (
          <LabeledSection title="Courier">
            <DataTableCourierStats
              shop={row.courierShop}
              network={row.courier}
              compact
              footer={courierInline}
            />
          </LabeledSection>
        ) : courierInline ? (
          <LabeledSection title="Courier">{courierInline}</LabeledSection>
        ) : null}

        <LabeledSection title="Dates">
          <OrderDateStack row={row} />
        </LabeledSection>

        <LabeledSection title="Employee">
          <OrderEmployeeTouchesCell row={row} />
        </LabeledSection>

        <LabeledSection title="Address">
          <DataTableCopyableText
            copyValue={row.shippingAddress}
            copyToastMessage="Address copied"
          >
            <TruncatedText
              className="text-sm leading-relaxed text-muted-foreground"
              lines={3}
            >
              {row.shippingAddress}
            </TruncatedText>
          </DataTableCopyableText>
        </LabeledSection>
      </div>
    </div>
  );
}
