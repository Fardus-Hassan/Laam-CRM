'use client';

import * as React from 'react';
import Link from 'next/link';
import { Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { OrgCustomerStatus } from '@laam/types';

import { FormField } from '@/components/form/form-field';
import { Can } from '@/components/auth/can';
import { FormInput } from '@/components/form/form-input';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_GRID_GAP,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import {
  orderFormOptionsApi,
  type OrderFormOptionRow,
} from '@/features/orders/api/order-form-options-api';
import { orgCustomerStatusesApi } from '@/features/settings/api/org-customer-statuses-api';
import { cn } from '@/lib/utils';

export function CustomerStatusesSettingsPage() {
  const [statuses, setStatuses] = React.useState<OrgCustomerStatus[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState({ label: '', slug: '', color: '' });
  const [busy, setBusy] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<OrgCustomerStatus | null>(null);

  const [tags, setTags] = React.useState<OrderFormOptionRow[]>([]);
  const [tagsLoading, setTagsLoading] = React.useState(true);
  const [tagEditingId, setTagEditingId] = React.useState<string | null>(null);
  const [tagDraft, setTagDraft] = React.useState({ label: '' });
  const [tagBusy, setTagBusy] = React.useState(false);
  const [tagDeleteTarget, setTagDeleteTarget] = React.useState<OrderFormOptionRow | null>(null);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      setStatuses(await orgCustomerStatusesApi.list());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load statuses');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshTags = React.useCallback(async () => {
    setTagsLoading(true);
    try {
      setTags(await orderFormOptionsApi.list('customer_tag'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load tags');
      setTags([]);
    } finally {
      setTagsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
    void refreshTags();
  }, [refresh, refreshTags]);

  function resetDraft() {
    setEditingId(null);
    setDraft({ label: '', slug: '', color: '' });
  }

  function startEdit(row: OrgCustomerStatus) {
    setEditingId(row.id);
    setDraft({ label: row.label, slug: row.slug, color: row.color ?? '' });
  }

  async function handleSave() {
    if (!draft.label.trim()) {
      toast.error('Label is required');
      return;
    }
    setBusy(true);
    try {
      await orgCustomerStatusesApi.upsert({
        id: editingId ?? undefined,
        label: draft.label.trim(),
        slug: draft.slug.trim() || undefined,
        color: draft.color.trim() || undefined,
        sortOrder: editingId
          ? statuses.find((s) => s.id === editingId)?.sortOrder ?? statuses.length
          : statuses.length,
        isActive: true,
      });
      toast.success(editingId ? 'Status updated' : 'Status created');
      resetDraft();
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  function resetTagDraft() {
    setTagEditingId(null);
    setTagDraft({ label: '' });
  }

  function startTagEdit(row: OrderFormOptionRow) {
    setTagEditingId(row.id);
    setTagDraft({ label: row.label });
  }

  async function handleTagSave() {
    const label = tagDraft.label.trim();
    if (!label) {
      toast.error('Tag name is required');
      return;
    }
    const value = label.replace(/\s+/g, '_').toLowerCase();
    setTagBusy(true);
    try {
      if (tagEditingId) {
        await orderFormOptionsApi.update(tagEditingId, { label, value });
        toast.success('Tag updated');
      } else {
        await orderFormOptionsApi.create({
          kind: 'customer_tag',
          label,
          value,
          sortOrder: tags.length,
        });
        toast.success('Tag created');
      }
      resetTagDraft();
      await refreshTags();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Tag save failed');
    } finally {
      setTagBusy(false);
    }
  }

  return (
    <PageShell
      title="Customer statuses"
      description="Statuses and tags for the Customers list — tags are selected on each customer."
    >
      <div className="mb-3 text-sm">
        <Link href="/dashboard/customers" className="text-primary hover:underline">
          ← Back to customers
        </Link>
      </div>

      <div className={cn(ORDER_SECTION_GRID_GAP, 'grid gap-4 lg:grid-cols-2')}>
        <Card>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-base">{editingId ? 'Edit status' : 'Add status'}</CardTitle>
          </CardHeader>
          <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
            <FormField label="Label">
              <FormInput
                value={draft.label}
                onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
                placeholder="e.g. Wholesale"
              />
            </FormField>
            <FormField label="Slug (optional)">
              <FormInput
                value={draft.slug}
                onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value }))}
                placeholder="premium_customer"
                disabled={Boolean(editingId && statuses.find((s) => s.id === editingId)?.isSystem)}
              />
            </FormField>
            <FormField label="Color (optional)">
              <FormInput
                value={draft.color}
                onChange={(e) => setDraft((d) => ({ ...d, color: e.target.value }))}
                placeholder="#0d9488"
              />
            </FormField>
            <div className="flex gap-2">
              <Can permission={['settings.manage', 'companies.edit']}>
                <Button type="button" disabled={busy} onClick={() => void handleSave()}>
                  <Plus className="size-4" />
                  {editingId ? 'Update' : 'Create'}
                </Button>
              </Can>
              {editingId ? (
                <Button type="button" variant="outline" onClick={resetDraft}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-base">Statuses</CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : statuses.length === 0 ? (
              <p className="text-sm text-muted-foreground">No statuses yet.</p>
            ) : (
              <ul className="space-y-2">
                {statuses.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{row.label}</p>
                      <p className="truncate text-xs text-muted-foreground">{row.slug}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {row.isSystem ? <Badge variant="secondary">System</Badge> : null}
                      {!row.isActive ? <Badge variant="outline">Inactive</Badge> : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => startEdit(row)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      {!row.isSystem ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => setDeleteTarget(row)}
                        >
                          Delete
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className={cn(ORDER_SECTION_GRID_GAP, 'mt-4 grid gap-4 lg:grid-cols-2')}>
        <Card>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-base">
              {tagEditingId ? 'Edit tag' : 'Add tag'}
            </CardTitle>
          </CardHeader>
          <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
            <p className="text-xs text-muted-foreground">
              Tags appear in the customer detail dropdown. Create them here first.
            </p>
            <FormField label="Tag name">
              <FormInput
                value={tagDraft.label}
                onChange={(e) => setTagDraft({ label: e.target.value })}
                placeholder="e.g. VIP, Modhu, Wholesale"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleTagSave();
                  }
                }}
              />
            </FormField>
            <div className="flex gap-2">
              <Can permission={['settings.manage', 'companies.edit', 'orders.create']}>
                <Button type="button" disabled={tagBusy} onClick={() => void handleTagSave()}>
                  <Plus className="size-4" />
                  {tagEditingId ? 'Update tag' : 'Create tag'}
                </Button>
              </Can>
              {tagEditingId ? (
                <Button type="button" variant="outline" onClick={resetTagDraft}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-base">Tags</CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {tagsLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : tags.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tags yet.</p>
            ) : (
              <ul className="space-y-2">
                {tags.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{row.label}</p>
                      {!row.isActive ? (
                        <p className="text-xs text-muted-foreground">Inactive</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => startTagEdit(row)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => setTagDeleteTarget(row)}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete status?"
        description={`Remove “${deleteTarget?.label ?? ''}”? Customers keep the old slug until reassigned.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await orgCustomerStatusesApi.remove(deleteTarget.id);
          toast.success('Status deleted');
          setDeleteTarget(null);
          await refresh();
        }}
      />

      <ConfirmDialog
        open={Boolean(tagDeleteTarget)}
        onOpenChange={(open) => !open && setTagDeleteTarget(null)}
        title="Delete tag?"
        description={`Remove “${tagDeleteTarget?.label ?? ''}”? Customers who already have this tag keep it until you remove it on their profile.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!tagDeleteTarget) return;
          await orderFormOptionsApi.remove(tagDeleteTarget.id);
          toast.success('Tag deleted');
          setTagDeleteTarget(null);
          await refreshTags();
        }}
      />
    </PageShell>
  );
}
