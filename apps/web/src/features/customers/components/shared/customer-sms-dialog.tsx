'use client';

import * as React from 'react';

import { GatewaySmsDialog } from '@/features/orders/components/shared/order-sms-dialog';
import { customersApi } from '@/features/customers/api/customers-api';

type CustomerSmsTarget = {
  id: string;
  name: string;
  phone: string;
  customerNumber?: string;
};

export function CustomerSmsDialog({
  open,
  onOpenChange,
  customer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: CustomerSmsTarget;
}) {
  const placeholders = React.useMemo(
    () => ({
      customer_name: customer.name,
      phone: customer.phone,
      business_name: 'Laam',
      invoice_id: '',
      order_number: '',
      courier_invoice: '',
    }),
    [customer.name, customer.phone],
  );

  const label = customer.customerNumber ?? customer.name;

  return (
    <GatewaySmsDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Send SMS — ${label}`}
      toPhone={customer.phone}
      placeholders={placeholders}
      fallbackMessage={`Hi ${customer.name}.`}
      onSend={(message, templateId) =>
        customersApi.sendSms(customer.id, { message, templateId })
      }
    />
  );
}
