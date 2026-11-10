'use client';

import type { OrderDetail } from '@laam/types';
import {
  Ban,
  CalendarClock,
  Copy,
  Globe,
  MessageCircle,
  Phone,
  Truck,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { OrderAgeBadge } from '@/features/orders/components/shared/order-age-badge';
import { CourierConsignmentInline } from '@/features/orders/components/order-list/courier-consignment-inline';
import { RecoveredBadge } from '@/features/orders/components/order-list/recovered-badge';
import { ORDER_SECTION_BODY_CLASS } from '@/features/orders/components/create-order/section-layout';
import { ORDER_SOURCE_LABELS } from '@/features/orders/config/order-status';
import { calcOrderPaymentTotals } from '@/features/orders/lib/order-payment-totals';
import { ordersApi } from '@/features/orders/api/orders-api';
import { placeClickToCall } from '@/features/orders/lib/place-click-to-call';
import { securityApi } from '@/features/security/api/security-api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

type OrderDetailSidebarMetaProps = {
  order: OrderDetail;
  className?: string;
  /** Apply refreshed order after Activity is recorded. */
  onActivity?: (updated: OrderDetail) => void;
};

type OrderPaymentStripProps = {
  order: OrderDetail;
  className?: string;
};

/** Compact order identity for the detail sidebar (replaces the old full-width header). */
export function OrderDetailSidebarMeta({
  order,
  className,
  onActivity,
}: OrderDetailSidebarMetaProps) {
  const phoneDigits = order.customerPhone.replace(/\D/g, '');
  const clientIp = order.clientIp?.trim();
  const { confirm, confirmDialog } = useConfirmDialog();

  function logClientActivity(
    action: 'whatsapp_opened' | 'phone_copied',
    description?: string,
  ) {
    void ordersApi
      .recordActivity(order.id, { action, description })
      .then((updated) => onActivity?.(updated))
      .catch(() => {
        /* non-blocking audit */
      });
  }

  async function refreshAfterCall() {
    const updated = await ordersApi.getOrder(order.orderNumber);
    if (updated) onActivity?.(updated);
  }

  async function blockTarget(type: 'ip' | 'mobile', value: string) {
    const label = type === 'ip' ? 'IP address' : 'mobile number';
    const ok = await confirm({
      title: `Block this ${label}?`,
      description: `${value} will be blocked for 30 days. New orders (CRM + website) with this ${label} will be rejected.`,
      confirmLabel: 'Block',
      destructive: true,
    });
    if (!ok) return;

    try {
      await securityApi.createBlocked({
        type,
        value,
        reason: 'manual',
        note: `Blocked from order ${order.orderNumber}`,
        expiresInDays: 30,
        lastOrderId: order.id,
      });
      toast.success(`${label} blocked for 30 days`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : `Failed to block ${label}`,
      );
    }
  }

  const utmBits = [
    order.utmSource ? `src=${order.utmSource}` : null,
    order.utmMedium ? `medium=${order.utmMedium}` : null,
    order.utmCampaign ? `camp=${order.utmCampaign}` : null,
    order.utmId ? `id=${order.utmId}` : null,
    order.utmContent ? `content=${order.utmContent}` : null,
  ].filter(Boolean);

  return (
    <Card
      className={cn('w-full gap-0 overflow-hidden py-0 shadow-none', className)}
    >
      <CardContent className={cn('space-y-3', ORDER_SECTION_BODY_CLASS)}>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="text-base font-semibold tracking-tight">
              {order.orderNumber}
            </h2>
            <StatusBadge status={order.status} kind="order" />
            {order.recoveredFromIncomplete ? (
              <RecoveredBadge className="text-[10px]" />
            ) : null}
            <OrderAgeBadge createdAt={order.createdAt} status={order.status} />
            {order.orderTag ? (
              <Badge variant="outline" className="rounded-md font-normal">
                {order.orderTag}
              </Badge>
            ) : null}
          </div>

          <div className="space-y-1 text-xs text-muted-foreground">
            <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <UserRound className="size-3.5 shrink-0" />
              <span className="truncate">{order.customerName}</span>
            </p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-5">
              <span>{ORDER_SOURCE_LABELS[order.source] ?? order.source}</span>
              <span className="text-border">·</span>
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3" />
                {formatDateTime(order.createdAt)}
              </span>
              {order.incompleteAt &&
              Math.abs(
                new Date(order.createdAt).getTime() -
                  new Date(order.incompleteAt).getTime(),
              ) > 60_000 ? (
                <>
                  <span className="text-border">·</span>
                  <span title="When the customer first filled the checkout form">
                    Form filled {formatDateTime(order.incompleteAt)}
                  </span>
                </>
              ) : null}
            </p>
            {clientIp ? (
              <p className="flex flex-wrap items-center gap-1.5 pl-5 font-mono text-[11px]">
                <Globe className="size-3 shrink-0" />
                <span className="text-foreground">{clientIp}</span>
              </p>
            ) : (
              <p className="pl-5 text-[11px] text-muted-foreground">
                IP not captured (manual / older order)
              </p>
            )}
            {utmBits.length ? (
              <p
                className="truncate pl-5 text-[11px]"
                title={utmBits.join(' · ')}
              >
                UTM · {utmBits.join(' · ')}
              </p>
            ) : null}
            {order.assignedAgentName ? (
              <p className="pl-5">Agent: {order.assignedAgentName}</p>
            ) : null}
            {order.courierConsignmentId ? (
              <div className="flex items-start gap-1.5">
                <Truck className="mt-0.5 size-3.5 shrink-0" />
                <CourierConsignmentInline
                  orderId={order.id}
                  orderNumber={order.orderNumber}
                  provider={order.courierProvider}
                  consignmentId={order.courierConsignmentId}
                  courierStatus={order.courierStatus}
                  customerPhone={order.customerPhone}
                  className="flex-1"
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 max-w-full px-2 text-xs"
            onClick={() => {
              void navigator.clipboard.writeText(order.customerPhone);
              toast.success('Phone copied');
              logClientActivity('phone_copied', order.customerPhone);
            }}
          >
            <Copy className="size-3" />
            <span className="truncate">{order.customerPhone}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => {
              void placeClickToCall({
                phoneNumber: order.customerPhone,
                orderId: order.id,
                onSuccess: () => void refreshAfterCall(),
                onHangup: () => void refreshAfterCall(),
              });
            }}
          >
            <Phone className="size-3" />
            Call
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => {
              window.open(
                `https://wa.me/${phoneDigits}`,
                '_blank',
                'noopener,noreferrer',
              );
              logClientActivity('whatsapp_opened', order.customerPhone);
            }}
          >
            <MessageCircle className="size-3" />
            WhatsApp
          </Button>
        </div>

        <Can permission="security.manage">
          <div className="space-y-1.5 border-t border-border/60 pt-2">
            <p className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
              <Globe className="size-3 shrink-0" />
              <span className="text-[10px] uppercase tracking-wide">
                Customer IP
              </span>
              {clientIp ? (
                <span className="text-foreground">{clientIp}</span>
              ) : (
                <span>Not captured</span>
              )}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => void blockTarget('mobile', order.customerPhone)}
              >
                <Ban className="size-3" />
                Block mobile
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={!clientIp}
                title={clientIp ? `Block ${clientIp}` : 'No IP on this order'}
                onClick={() => {
                  if (!clientIp) return;
                  void blockTarget('ip', clientIp);
                }}
              >
                <Ban className="size-3" />
                Block IP
                {clientIp ? (
                  <span className="max-w-[9rem] truncate font-mono font-normal opacity-90">
                    {clientIp}
                  </span>
                ) : null}
              </Button>
            </div>
          </div>
        </Can>
      </CardContent>
      {confirmDialog}
    </Card>
  );
}

/** Compact payment snapshot — sits under money totals in the sidebar. */
export function OrderPaymentStrip({
  order,
  className,
}: OrderPaymentStripProps) {
  const { paid, due } = calcOrderPaymentTotals(order);
  const paidRatio =
    order.amount > 0
      ? Math.min(100, Math.round((paid / order.amount) * 100))
      : 0;

  return (
    <div
      className={cn(
        'space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2.5',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Payment
        </p>
        <Badge
          variant={
            order.paymentStatus === 'paid'
              ? 'success'
              : order.paymentStatus === 'partial'
                ? 'warning'
                : 'outline'
          }
          className="rounded-md uppercase"
        >
          {order.paymentStatus}
        </Badge>
      </div>
      <div className="grid grid-cols-3 gap-1.5 text-sm">
        <div className="rounded-md bg-background/80 px-2 py-1.5">
          <p className="text-[10px] text-muted-foreground">Total</p>
          <p className="text-xs font-semibold tabular-nums">
            {formatCurrency(order.amount)}
          </p>
        </div>
        <div className="rounded-md bg-primary/5 px-2 py-1.5">
          <p className="text-[10px] text-muted-foreground">Paid</p>
          <p className="text-xs font-semibold tabular-nums text-primary">
            {formatCurrency(paid)}
          </p>
        </div>
        <div className="rounded-md bg-background/80 px-2 py-1.5">
          <p className="text-[10px] text-muted-foreground">Due</p>
          <p
            className={cn(
              'text-xs font-semibold tabular-nums',
              due > 0 ? 'text-destructive' : 'text-foreground',
            )}
          >
            {formatCurrency(due)}
          </p>
        </div>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            paidRatio >= 100 ? 'bg-primary' : 'bg-primary/70',
          )}
          style={{ width: `${paidRatio}%` }}
        />
      </div>
      <p className="text-[10px] text-muted-foreground">
        {paidRatio}% collected
        {order.paymentMethod ? ` · ${order.paymentMethod}` : ''}
      </p>
    </div>
  );
}

/** @deprecated Use OrderDetailSidebarMeta — kept as alias for older imports. */
export function OrderDetailHeader(props: OrderDetailSidebarMetaProps) {
  return <OrderDetailSidebarMeta {...props} />;
}
