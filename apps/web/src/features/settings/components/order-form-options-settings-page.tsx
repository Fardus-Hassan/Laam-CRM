'use client';

import * as React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { orderFormOptionsApi, type OrderFormOptionRow } from '@/features/orders/api/order-form-options-api';
import { ordersApi } from '@/features/orders/api/orders-api';
import { cn } from '@/lib/utils';

const TABS = [
  { kind: 'source', label: 'Order Source' },
  { kind: 'order_tag', label: 'Order Tag' },
  { kind: 'payment_method', label: 'Payment Method' },
  { kind: 'status', label: 'Order Status' },
  { kind: 'cancel_reason', label: 'Cancel Reason' },
  { kind: 'hold_reason', label: 'Hold Reason' },
  { kind: 'default_courier_note', label: 'Courier Note' },
] as const;

type TabKind = (typeof TABS)[number]['kind'];

function slugFromLabel(label: string) {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) return '';
  return /^[a-z]/.test(slug) ? slug : `n_${slug}`;
}

function uniqueSlug(base: string, taken: string[]) {
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}_${n}`)) n += 1;
  return `${base}_${n}`;
}

export function OrderFormOptionsSettingsPage() {
  const [activeKind, setActiveKind] = React.useState<TabKind>('source');
  const [rows, setRows] = React.useState<OrderFormOptionRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draftLabel, setDraftLabel] = React.useState('');
  const [courierNote, setCourierNote] = React.useState('');
  const [courierNoteId, setCourierNoteId] = React.useState<string | null>(null);
  const [customerCreateSource, setCustomerCreateSource] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<OrderFormOptionRow | null>(null);

  const isCourierNote = activeKind === 'default_courier_note';

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await orderFormOptionsApi.list(activeKind);
      setRows(data);
      if (activeKind === 'default_courier_note') {
        const note = data[0];
        setCourierNote(note?.label ?? '');
        setCourierNoteId(note?.id ?? null);
      }
      if (activeKind === 'source') {
        const options = await ordersApi.getFormOptions();
        setCustomerCreateSource(options.customerCreateSource ?? '');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load options');
    } finally {
      setLoading(false);
    }
  }, [activeKind]);

  React.useEffect(() => {
    setEditingId(null);
    setDraftLabel('');
    void load();
  }, [load]);

  function startEdit(row: OrderFormOptionRow) {
    setEditingId(row.id);
    setDraftLabel(row.label);
  }

  function resetDraft() {
    setEditingId(null);
    setDraftLabel('');
  }

  async function handleSave() {
    const label = draftLabel.trim();
    if (!label) {
      toast.error('Label is required');
      return;
    }
    setBusy(true);
    try {
      if (editingId) {
        await orderFormOptionsApi.update(editingId, { label });
        toast.success('Updated');
      } else {
        const value = uniqueSlug(
          slugFromLabel(label) || 'option',
          rows.map((row) => row.value),
        );
        await orderFormOptionsApi.create({
          kind: activeKind,
          value,
          label,
        });
        toast.success('Added');
      }
      resetDraft();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCustomerCreateSource(next: string) {
    setBusy(true);
    try {
      const saved = await ordersApi.setCustomerCreateSource(next);
      setCustomerCreateSource(saved.customerCreateSource);
      toast.success(
        saved.customerCreateSource
          ? 'Customer Create Order source saved'
          : 'Customer Create Order will not auto-set source',
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCourierNote() {
    if (!courierNoteId) {
      toast.error('Courier note row missing');
      return;
    }
    setBusy(true);
    try {
      await orderFormOptionsApi.update(courierNoteId, { label: courierNote });
      toast.success('Courier note saved');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await orderFormOptionsApi.remove(deleteTarget.id);
      toast.success('Deleted');
      setDeleteTarget(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(row: OrderFormOptionRow) {
    setBusy(true);
    try {
      await orderFormOptionsApi.update(row.id, { isActive: !row.isActive });
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell
      title="Order form options"
      description="Manage Source, Tags, Payment, Status, Cancel Reason, Hold Reason, and default Courier Note. Districts are the fixed Bangladesh list. Order Source also controls the default when creating an order from a customer."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <Button
              key={tab.kind}
              type="button"
              size="sm"
              variant={activeKind === tab.kind ? 'default' : 'outline'}
              onClick={() => setActiveKind(tab.kind)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        {isCourierNote ? (
          <Card className="gap-0 py-0 shadow-none">
            <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
              <CardTitle className="text-sm">Default courier note</CardTitle>
            </CardHeader>
            <CardContent className={cn('space-y-3', ORDER_SECTION_BODY_CLASS)}>
              <FormField label="Note text">
                <FormTextarea
                  rows={5}
                  value={courierNote}
                  onChange={(e) => setCourierNote(e.target.value)}
                />
              </FormField>
              <Can permission={['settings.manage', 'orders.create']}>
                <Button type="button" size="sm" disabled={busy || loading} onClick={() => void handleSaveCourierNote()}>
                  Save courier note
                </Button>
              </Can>
            </CardContent>
          </Card>
        ) : (
          <>
            {activeKind === 'source' ? (
              <Card className="gap-0 py-0 shadow-none">
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">Customer → Create Order</CardTitle>
                </CardHeader>
                <CardContent className={cn('space-y-2', ORDER_SECTION_BODY_CLASS)}>
                  <p className="text-xs text-muted-foreground">
                    Used when staff click Order on the customer list or create an order from
                    customer details. Staff can still change it on the form.
                  </p>
                  <FormField
                    label="Default order source"
                    hint="System default is TeleSales. Used when staff click Order on Customers."
                  >
                    <FormSelect
                      searchable={false}
                      disabled={busy || loading}
                      value={customerCreateSource || 'telesales'}
                      onChange={(next) => void handleSaveCustomerCreateSource(next)}
                      options={[
                        { value: 'telesales', label: 'TeleSales (system default)' },
                        ...rows
                          .filter((row) => row.isActive && row.value !== 'telesales')
                          .map((row) => ({ value: row.value, label: row.label })),
                        { value: '', label: 'Ask on form (or last order source)' },
                      ]}
                      placeholder="Select source"
                    />
                  </FormField>
                </CardContent>
              </Card>
            ) : null}
            <Card className="gap-0 py-0 shadow-none">
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">{editingId ? 'Edit option' : 'Add option'}</CardTitle>
              </CardHeader>
              <CardContent
                className={cn(
                  'flex flex-wrap items-end gap-3',
                  ORDER_SECTION_BODY_CLASS,
                )}
              >
                <FormField label="Label" required className="min-w-[16rem] flex-1">
                  <FormInput
                    value={draftLabel}
                    onChange={(e) => setDraftLabel(e.target.value)}
                    placeholder="Display label"
                  />
                </FormField>
                <div className="flex items-end gap-2">
                  <Can permission={['settings.manage', 'orders.create']}>
                    <Button type="button" size="sm" disabled={busy} onClick={() => void handleSave()}>
                      <Plus className="size-3.5" />
                      {editingId ? 'Update' : 'Add'}
                    </Button>
                    {editingId ? (
                      <Button type="button" size="sm" variant="ghost" onClick={resetDraft}>
                        Cancel
                      </Button>
                    ) : null}
                  </Can>
                </div>
              </CardContent>
            </Card>

            <Card className="gap-0 py-0 shadow-none">
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">
                  {TABS.find((t) => t.kind === activeKind)?.label} list
                </CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS)}>
                {loading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : rows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No options yet.</p>
                ) : (
                  <div className="divide-y rounded-md border">
                    {rows.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{row.label}</p>
                          <p className="font-mono text-xs text-muted-foreground">{row.value}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={row.isActive ? 'default' : 'secondary'}>
                            {row.isActive ? 'Active' : 'Hidden'}
                          </Badge>
                          <Can permission={['settings.manage', 'orders.create']}>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void toggleActive(row)}
                            >
                              {row.isActive ? 'Hide' : 'Show'}
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => startEdit(row)}>
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </Can>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete option?"
        description={
          deleteTarget
            ? `Remove “${deleteTarget.label}” from Create Order dropdowns?`
            : 'Remove this option from Create Order dropdowns?'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => void handleDelete()}
      />
    </PageShell>
  );
}
