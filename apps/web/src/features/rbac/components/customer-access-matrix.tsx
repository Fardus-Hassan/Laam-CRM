'use client';

import type { CustomerAccessAcl } from '@laam/types';
import { UNRESTRICTED_CUSTOMER_ACCESS } from '@laam/types';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type CustomerAccessMatrixProps = {
  value: CustomerAccessAcl;
  onChange: (next: CustomerAccessAcl) => void;
  disabled?: boolean;
  className?: string;
};

/** Role toggle: see all customers vs only assigned (mirrors order assigned-only). */
export function CustomerAccessMatrix({
  value,
  onChange,
  disabled,
  className,
}: CustomerAccessMatrixProps) {
  const assignedOnly = Boolean(value.assignedOnly);

  return (
    <div className={cn('space-y-3 rounded-lg border border-border/70 p-4', className)}>
      <div>
        <p className="text-sm font-semibold">Customer access</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Still needs View customers. Choose whether this role sees every customer or only
          ones assigned to them.
        </p>
      </div>

      <div className="flex items-start gap-2 rounded-md bg-muted/40 p-3">
        <input
          id="customer-access-assigned-only"
          type="checkbox"
          className="mt-0.5 size-4 rounded border-border"
          checked={assignedOnly}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              ...(value ?? UNRESTRICTED_CUSTOMER_ACCESS),
              assignedOnly: e.target.checked,
            })
          }
        />
        <Label htmlFor="customer-access-assigned-only" className="block space-y-0.5">
          <span className="text-sm font-medium">Only customers assigned to them</span>
          <span className="block text-xs font-normal text-muted-foreground">
            Customer list, export, and profile open only for customers assigned via Assign to.
            Unchecked = see all customers in the organization.
          </span>
        </Label>
      </div>
    </div>
  );
}
