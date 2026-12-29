'use client';

import Link from 'next/link';
import type { CustomerListItem, CustomerSegmentCount, CustomerStatus } from '@laam/types';
import {
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Phone,
  ShoppingBag,
} from 'lucide-react';

import type { CrmRowContext } from '@/components/data-table';
import { DataTableCopyableText, DataTablePersonCell, TruncatedText } from '@/components/data-table/cells';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { CourierScoreCell } from '@/features/customers/components/shared/courier-score-cell';
import { CustomerFollowUpControl } from '@/features/customers/components/shared/customer-follow-up-control';
import { CustomerStatusSelect } from '@/features/customers/components/shared/customer-status-select';
import { CustomerTagsEditor } from '@/features/customers/components/shared/customer-tags-editor';
import { customerCreateOrderHref } from '@/features/customers/lib/customer-create-order-href';
import { formatCustomerDate } from '@/features/customers/components/customer-list/customer-table-columns';
import { placeClickToCall } from '@/features/orders/lib/place-click-to-call';
import { formatCurrency } from '@/lib/format';

type CustomerTableMobileCardProps = {
  row: CustomerListItem;
  ctx: CrmRowContext<CustomerListItem>;
  onNoteClick?: (row: CustomerListItem) => void;
  onFollowUpSaved?: (row: CustomerListItem, followUpDue: string) => void;
  statusOptions?: CustomerSegmentCount[];
  onStatusChange?: (row: CustomerListItem, status: CustomerStatus) => void | Promise<void>;
  onTagsChange?: (row: CustomerListItem, tags: string[]) => void | Promise<void>;
};

export function CustomerTableMobileCard({
  row,
  ctx,
  onNoteClick,
  onFollowUpSaved,
  statusOptions = [],
  onStatusChange,
  onTagsChange,
}: CustomerTableMobileCardProps) {
  const phoneDigits = row.phone.replace(/\D/g, '');

  return (
    <div className="divide-y divide-border/60">
      <header className="flex items-start gap-3 p-4">
        <Checkbox
          checked={ctx.isSelected}
          onCheckedChange={(value) => ctx.toggleSelected(Boolean(value))}
          aria-label={`Select customer ${row.name}`}
          className="mt-1"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {onStatusChange ? (
              <CustomerStatusSelect
                row={row}
                options={statusOptions}
                onChange={onStatusChange}
                compact
              />
            ) : null}
            <Link
              href={`/dashboard/customers/${encodeURIComponent(row.customerNumber)}`}
              className="text-base font-semibold text-primary hover:underline"
            >
              #{row.customerNumber}
            </Link>
          </div>
          <DataTablePersonCell
            compact
            name={row.name}
            sourceLabel={`Joined ${formatCustomerDate(row.createdAt)}`}
            phoneSlot={<DataTableCopyableText value={row.phone} className="text-sm" />}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2"
              onClick={() => {
                void placeClickToCall({ phoneNumber: row.phone });
              }}
              aria-label="Call"
            >
              <Phone className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2"
              onClick={() => window.open(`https://wa.me/${phoneDigits}`, '_blank', 'noopener,noreferrer')}
            >
              <MessageCircle className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={
                row.hasNotes ? 'h-7 px-2 text-primary' : 'h-7 px-2 text-muted-foreground'
              }
              onClick={() => onNoteClick?.(row)}
              aria-label={row.hasNotes ? 'View note' : 'Add note'}
            >
              {row.hasNotes ? (
                <MessageSquare className="size-3.5" />
              ) : (
                <MessageSquarePlus className="size-3.5" />
              )}
              Note
            </Button>
            <Button type="button" size="sm" className="h-7 px-2" asChild>
              <Link href={customerCreateOrderHref(row.phone)}>
                <ShoppingBag className="size-3.5" />
                Order
              </Link>
            </Button>
            <CustomerFollowUpControl
              customerId={row.id}
              customerName={row.name}
              followUpDue={row.followUpDue}
              hasFollowUp={row.hasFollowUp}
              assignedAgentName={row.assignedAgentName}
              onSaved={(due) => onFollowUpSaved?.(row, due)}
            />
          </div>
        </div>
      </header>
      <div className="grid gap-3 p-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Orders</p>
          <p className="font-medium tabular-nums">{row.orderCount}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Delivered completed</p>
          <p className="font-medium tabular-nums">{row.deliveredCount}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Total spent</p>
          <p className="font-medium tabular-nums">{formatCurrency(row.totalSpent)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Follow-up</p>
          <p className="font-medium tabular-nums">
            {row.followUpDue ? formatCustomerDate(row.followUpDue) : 'Not set'}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Employee</p>
          <p className="font-medium">
            {row.assignedAgentName?.trim() || 'Unassigned'}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Courier score</p>
          <CourierScoreCell
            score={row.courierScore}
            shop={row.courierShop}
            orderCount={row.orderCount}
            deliveredCount={row.deliveredCount}
            compact
          />
        </div>
        {row.recentProducts[0] ? (
          <div className="sm:col-span-2">
            <p className="text-xs text-muted-foreground">Last product</p>
            <TruncatedText>{row.recentProducts[0].productName}</TruncatedText>
          </div>
        ) : null}
        {row.address ? (
          <div className="sm:col-span-2">
            <p className="text-xs text-muted-foreground">Address</p>
            <TruncatedText className="text-muted-foreground">{row.address}</TruncatedText>
          </div>
        ) : null}
        <div className="sm:col-span-2">
          <p className="mb-1 text-xs text-muted-foreground">Tags</p>
          {onTagsChange ? (
            <CustomerTagsEditor
              tags={row.tags}
              compact
              onSave={async (tags) => {
                await onTagsChange(row, tags);
              }}
            />
          ) : row.tags.length > 0 ? (
            <div className="flex max-w-full flex-wrap gap-1" title={row.tags.join(', ')}>
              {row.tags.map((tag, index) => (
                <Badge
                  key={`${tag}-${index}`}
                  variant="secondary"
                  className="flex max-w-full min-w-0 whitespace-normal break-words rounded-md leading-tight"
                  title={tag}
                >
                  {tag}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No tag</p>
          )}
        </div>
      </div>
    </div>
  );
}
