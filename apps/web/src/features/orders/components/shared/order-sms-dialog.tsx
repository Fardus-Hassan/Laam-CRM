'use client';

import * as React from 'react';
import type { OrderDetail } from '@laam/types';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { orderSmsApi, smsSettingsApi } from '@/features/settings/api/sms-settings-api';

type GatewaySmsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  toPhone: string;
  placeholders: Record<string, string>;
  fallbackMessage: string;
  onSend: (
    message: string,
    templateId?: string,
  ) => Promise<{ message?: string; toPhone: string }>;
};

function applyPlaceholders(template: string, placeholders: Record<string, string>) {
  let out = template;
  for (const [key, value] of Object.entries(placeholders)) {
    out = out.replaceAll(`{${key}}`, value).replaceAll(`[${key}]`, value);
  }
  return out;
}

export function GatewaySmsDialog({
  open,
  onOpenChange,
  title,
  toPhone,
  placeholders,
  fallbackMessage,
  onSend,
}: GatewaySmsDialogProps) {
  const [templates, setTemplates] = React.useState<
    Array<{ id: string; label: string; message: string }>
  >([]);
  const [templateId, setTemplateId] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [sending, setSending] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void smsSettingsApi
      .listTemplates()
      .then((list) => {
        if (cancelled) return;
        const enabled = list.filter((t) => t.enabled);
        setTemplates(enabled.map((t) => ({ id: t.id, label: t.label, message: t.message })));
        const first = enabled[0];
        if (first) {
          setTemplateId(first.id);
          setMessage(applyPlaceholders(first.message || '', placeholders));
        } else {
          setTemplateId('');
          setMessage(fallbackMessage);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTemplates([]);
          setTemplateId('');
          setMessage(fallbackMessage);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, placeholders, fallbackMessage]);

  React.useEffect(() => {
    if (!open || !templateId) return;
    const template = templates.find((t) => t.id === templateId);
    if (!template) return;
    setMessage(applyPlaceholders(template.message || '', placeholders));
  }, [templateId, templates, open, placeholders]);

  async function handleSend() {
    if (!message.trim()) {
      toast.error('Enter a message');
      return;
    }
    setSending(true);
    try {
      const result = await onSend(message.trim(), templateId || undefined);
      toast.success(result.message || `SMS sent to ${result.toPhone}`);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'SMS failed');
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {templates.length > 0 ? (
            <FormField label="Template">
              <FormSearchSelect
                value={templateId}
                options={templates.map((t) => ({ value: t.id, label: t.label }))}
                onChange={setTemplateId}
              />
            </FormField>
          ) : null}
          <FormField label="Message">
            <FormTextarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">Count: {message.length}</p>
          </FormField>
          <p className="text-xs text-muted-foreground">To: {toPhone}</p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => void handleSend()}
            disabled={!message.trim() || sending}
          >
            {sending ? 'Sending…' : 'Send SMS'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type OrderSmsTarget = Pick<
  OrderDetail,
  'id' | 'orderNumber' | 'customerPhone' | 'customerName' | 'courierConsignmentId'
>;

export function OrderSmsDialog({
  open,
  onOpenChange,
  order,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: OrderSmsTarget;
}) {
  const placeholders = React.useMemo(
    () => ({
      customer_name: order.customerName,
      invoice_id: order.orderNumber,
      order_number: order.orderNumber,
      phone: order.customerPhone,
      business_name: 'Laam',
      courier_invoice: order.courierConsignmentId ?? '',
    }),
    [
      order.customerName,
      order.orderNumber,
      order.customerPhone,
      order.courierConsignmentId,
    ],
  );

  return (
    <GatewaySmsDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Send SMS — ${order.orderNumber}`}
      toPhone={order.customerPhone}
      placeholders={placeholders}
      fallbackMessage={`Hi ${order.customerName}, regarding order ${order.orderNumber}.`}
      onSend={(message, templateId) =>
        orderSmsApi.send(order.id, {
          message,
          templateId,
        })
      }
    />
  );
}
