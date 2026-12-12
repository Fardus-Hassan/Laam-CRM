'use client';

import Link from 'next/link';
import { MessageSquare, MessageSquarePlus } from 'lucide-react';
import type { OrderListRow } from '@laam/types';
import type { CrmColumnDef } from '@/components/data-table';
import {
  DataTableCourierStats,
  DataTableCopyableText,
  DataTableEmptyValue,
  DataTableMoneySummary,
  DataTablePersonCell,
  TruncatedText,
} from '@/components/data-table/cells';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { CustomerOrderContextBadges } from '@/features/orders/components/order-list/customer-order-context-badges';
import { IncompleteReasonBadge } from '@/features/orders/components/order-list/incomplete-reason-badge';
import { OrderEmployeeTouchesCell } from '@/features/orders/components/order-list/order-employee-touches-cell';
import { RecoveredBadge } from '@/features/orders/components/order-list/recovered-badge';
import { FormPhoneInput } from '@/components/form/form-phone-input';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ORDER_SOURCE_LABELS } from '@/features/orders/config/order-status';
import { CourierConsignmentInline } from '@/features/orders/components/order-list/courier-consignment-inline';
import { OrderDateStack } from '@/features/orders/components/order-list/order-date-stack';
import { OrderIdProductsCell } from '@/features/orders/components/order-list/order-id-products-cell';
import { LandingUrlCell } from '@/features/orders/components/order-list/landing-url-cell';
import { OrderFollowUpControl } from '@/features/orders/components/shared/order-follow-up-control';
import { placeClickToCall } from '@/features/orders/lib/place-click-to-call';

export { formatOrderDateTime } from '@/features/orders/components/order-list/order-date-stack';

export function buildOrderTableColumns(options?: {
  onNoteClick?: (row: OrderListRow) => void;
  onFollowUpSaved?: (orderId: string, followUpDueAt: string) => void;
  onSmsClick?: (row: OrderListRow) => void;
  /** Incomplete queue only — landing / order-source URL with See more. */
  showLandingUrl?: boolean;
}): CrmColumnDef<OrderListRow>[] {
  const onNoteClick = options?.onNoteClick;
  const onFollowUpSaved = options?.onFollowUpSaved;
  const onSmsClick = options?.onSmsClick;
  const showLandingUrl = Boolean(options?.showLandingUrl);
  const columns: CrmColumnDef<OrderListRow>[] = [
    {
      id: 'status',
      header: 'Status',
      enableSorting: true,
      size: 148,
      minSize: 128,
      meta: {
        label: 'Status',
        priority: 'primary',
        headerClassName: 'min-w-[128px] text-center',
        cellClassName: 'min-w-[128px]',
        align: 'center',
      },
      cell: ({ row }) => (
        <div className="mx-auto flex w-full flex-col items-center justify-center gap-1 text-center">
          {row.original.incompleteReason ? (
            <IncompleteReasonBadge
              reason={row.original.incompleteReason}
              externalStatus={row.original.externalStatus}
            />
          ) : (
            <StatusBadge status={row.original.status} kind="order" />
          )}
          <CustomerOrderContextBadges row={row.original} />
          {row.original.recoveredFromIncomplete ? <RecoveredBadge /> : null}
          {row.original.courierSubmitFailed ? (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className="inline-flex max-w-full cursor-default truncate rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide"
                    style={{
                      backgroundColor:
                        'color-mix(in oklab, var(--brand-accent, #E8B931) 28%, transparent)',
                      color: 'var(--brand-accent-fg, inherit)',
                      border:
                        '1px solid color-mix(in oklab, var(--brand-accent, #E8B931) 55%, transparent)',
                    }}
                  >
                    Book fail
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs text-xs">
                  {row.original.courierSubmitError
                    ? `Courier submit failed: ${row.original.courierSubmitError}`
                    : 'Courier submit failed'}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}
        </div>
      ),
    },
    {
      id: 'notes',
      header: 'Notes',
      size: 52,
      minSize: 48,
      maxSize: 52,
      meta: {
        label: 'Notes',
        priority: 'secondary',
        headerClassName: 'w-12 text-center',
        cellClassName: 'w-12 text-center',
        align: 'middle',
      },
      cell: ({ row }) => (
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className={
                  row.original.hasNote
                    ? 'size-8 text-primary'
                    : 'size-8 text-muted-foreground'
                }
                aria-label={row.original.hasNote ? 'View note' : 'Add note'}
                onClick={() => onNoteClick?.(row.original)}
              >
                {row.original.hasNote ? (
                  <MessageSquare className="size-4" />
                ) : (
                  <MessageSquarePlus className="size-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right" className="max-w-[220px]">
              {row.original.lastNotePreview?.trim()
                ? row.original.lastNotePreview
                : row.original.hasNote
                  ? 'Open to view note history'
                  : 'Add note'}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ),
    },
    {
      id: 'products',
      header: 'ID & Products',
      size: 200,
      minSize: 180,
      // No maxSize — absorbs leftover width on large screens.
      meta: {
        label: 'ID & Products',
        priority: 'primary',
        headerClassName: 'min-w-[180px]',
        cellClassName: 'min-w-[180px]',
        align: 'top',
      },
      cell: ({ row }) => (
        <OrderIdProductsCell
          orderId={row.original.id}
          orderNumber={row.original.orderNumber}
          products={row.original.products}
          courierLocked={Boolean(row.original.courierConsignmentId)}
          memberEngagement={row.original.memberEngagement}
        />
      ),
    },
    {
      id: 'customer',
      header: 'Name & Number',
      enableSorting: true,
      // Phone + 4 contact actions + follow-up icon (fixed, no stretch).
      size: 298,
      minSize: 298,
      maxSize: 298,
      meta: {
        label: 'Customer',
        priority: 'primary',
        headerClassName: 'w-[298px]',
        cellClassName: 'w-[298px] overflow-hidden',
        align: 'top',
      },
      cell: ({ row }) => (
        <DataTablePersonCell
          compact
          className="w-max max-w-full"
          name={row.original.customerName}
          nameHref={`/dashboard/orders/${row.original.orderNumber}`}
          sourceLabel={ORDER_SOURCE_LABELS[row.original.source]}
          phoneSlot={
            <div className="flex max-w-full items-center gap-0.5">
              <FormPhoneInput
                value={row.original.customerPhone}
                readOnly
                layout="inline"
                showCopy
                showSms
                onSms={onSmsClick ? () => onSmsClick(row.original) : undefined}
                showCall
                onCall={() =>
                  placeClickToCall({
                    phoneNumber: row.original.customerPhone,
                    orderId: row.original.id,
                  })
                }
                showWhatsapp
                className="pointer-events-auto h-8"
              />
              <OrderFollowUpControl
                orderId={row.original.id}
                orderNumber={row.original.orderNumber}
                followUpDueAt={row.original.followUpDueAt}
                followUpSetAt={row.original.followUpSetAt}
                onSaved={(followUpDueAt) =>
                  onFollowUpSaved?.(row.original.id, followUpDueAt)
                }
              />
            </div>
          }
        />
      ),
    },
    {
      id: 'date',
      header: 'Date',
      enableSorting: true,
      size: 178,
      minSize: 178,
      maxSize: 178,
      meta: {
        label: 'Dates',
        priority: 'secondary',
        headerClassName: 'w-[178px]',
        cellClassName: 'w-[178px] whitespace-nowrap overflow-hidden',
        align: 'top',
      },
      cell: ({ row }) => <OrderDateStack row={row.original} />,
    },
    {
      id: 'address',
      header: 'Address',
      size: 220,
      minSize: 180,
      // Flexible — takes most extra space on large monitors.
      meta: {
        label: 'Address',
        priority: 'hidden-mobile',
        headerClassName: 'min-w-[180px]',
        cellClassName: 'min-w-[180px]',
        align: 'top',
      },
      cell: ({ row }) => (
        <DataTableCopyableText
          copyValue={row.original.shippingAddress}
          copyToastMessage="Address copied"
        >
          <Link
            href={`/dashboard/orders/${row.original.orderNumber}`}
            className="block hover:underline"
          >
            <TruncatedText
              className="text-xs leading-relaxed text-muted-foreground"
              lines={3}
            >
              {row.original.shippingAddress}
            </TruncatedText>
          </Link>
        </DataTableCopyableText>
      ),
    },
    ...(showLandingUrl
      ? ([
          {
            id: 'landingUrl',
            header: 'Landing URL',
            size: 220,
            minSize: 180,
            meta: {
              label: 'Landing URL',
              priority: 'secondary',
              headerClassName: 'min-w-[180px]',
              cellClassName: 'min-w-[180px] overflow-hidden',
              align: 'top',
            },
            cell: ({ row }) => (
              <LandingUrlCell landingUrl={row.original.landingUrl} />
            ),
          },
        ] as CrmColumnDef<OrderListRow>[])
      : []),
    {
      id: 'employee',
      header: 'Employee',
      size: 148,
      minSize: 130,
      // Flexible so full name fits without overlapping the copy icon.
      meta: {
        label: 'Employee',
        priority: 'secondary',
        headerClassName: 'min-w-[130px]',
        cellClassName: 'min-w-[130px] overflow-hidden whitespace-normal',
        align: 'top',
      },
      cell: ({ row }) => <OrderEmployeeTouchesCell row={row.original} />,
    },
    {
      id: 'summary',
      header: 'Summary',
      size: 124,
      minSize: 124,
      maxSize: 124,
      meta: {
        label: 'Summary',
        priority: 'primary',
        headerClassName: 'w-[124px]',
        cellClassName: 'w-[124px]',
        align: 'middle',
      },
      cell: ({ row }) => (
        <DataTableMoneySummary
          subtotal={row.original.subtotal}
          discount={row.original.discount}
          paid={row.original.paid}
          due={row.original.due}
        />
      ),
    },
    {
      id: 'courier',
      header: 'Success Rate',
      size: 190,
      minSize: 170,
      // Flexible on wide screens.
      meta: {
        label: 'Success Rate',
        priority: 'primary',
        headerClassName: 'min-w-[170px]',
        cellClassName: 'min-w-[170px]',
        align: 'middle',
      },
      cell: ({ row }) => {
        const stats = row.original.courier;
        const provider = row.original.courierProvider;
        const status = row.original.courierStatus;
        const consignment = row.original.courierConsignmentId;
        const hasCourier = Boolean(provider || status || consignment);
        const courierInline = hasCourier ? (
          <CourierConsignmentInline
            orderId={row.original.id}
            orderNumber={row.original.orderNumber}
            provider={provider}
            consignmentId={consignment}
            courierStatus={status}
            customerPhone={row.original.customerPhone}
          />
        ) : undefined;

        if (stats) {
          return (
            <DataTableCourierStats
              shop={row.original.courierShop}
              network={stats}
              compact
              footer={courierInline}
            />
          );
        }

        if (courierInline) return courierInline;
        return <DataTableEmptyValue />;
      },
    },
  ];
  return columns;
}

export const ORDER_TABLE_COLUMNS = buildOrderTableColumns();

export const ORDER_TABLE_PINNED = {
  left: ['status'],
};
