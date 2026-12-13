'use client';

import * as React from 'react';
import {
  isPackagingCategorySlug,
  isRawMaterialCategorySlug,
  type InventoryProductListItem,
  type SupplierListItem,
} from '@laam/types';
import {
  Boxes,
  Link2,
  Package,
  PackagePlus,
  Phone,
  RefreshCw,
  Search,
  Truck,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { useClientPagedRows } from '@/components/data-table/use-client-paged-rows';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { EmptyState } from '@/components/layout/empty-state';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import { ORDER_CARD_CLASS, ORDER_PAGE_GAP } from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

type SupplyKind = 'raw_material' | 'packaging';
type StatusFilter = 'all' | 'active' | 'inactive';

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function matchesSupplyKind(category: string | undefined, kind: SupplyKind) {
  return kind === 'packaging'
    ? isPackagingCategorySlug(category, category)
    : isRawMaterialCategorySlug(category, category);
}

function MetricCard({
  label,
  hint,
  value,
  icon: Icon,
  tone = 'default',
  loading,
}: {
  label: string;
  hint: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'warn' | 'ok';
  loading?: boolean;
}) {
  return (
    <Card
      className={cn(
        ORDER_CARD_CLASS,
        'overflow-hidden shadow-none',
        tone === 'warn' && 'border-amber-500/25 bg-amber-500/[0.04]',
        tone === 'ok' && 'border-primary/25 bg-primary/[0.04]',
      )}
    >
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl border',
            tone === 'warn' && 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300',
            tone === 'ok' && 'border-primary/20 bg-primary/10 text-primary',
            tone === 'default' && 'bg-muted/60 text-muted-foreground',
          )}
        >
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-8 w-24 animate-pulse rounded-md bg-muted" />
          ) : (
            <p className="mt-1 truncate text-2xl font-bold tracking-tight sm:text-[1.75rem]">
              {value}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function SupplierDialog({
  open,
  editing,
  materials,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  editing: SupplierListItem | null;
  materials: InventoryProductListItem[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState('');
  const [contactPerson, setContactPerson] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [status, setStatus] = React.useState<'active' | 'inactive'>('active');
  const [supplyKind, setSupplyKind] = React.useState<SupplyKind>('raw_material');
  const [suppliedProductIds, setSuppliedProductIds] = React.useState<string[]>([]);
  const [productSearch, setProductSearch] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const debouncedProductSearch = useDebounced(productSearch, 200);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setContactPerson(editing.contactPerson ?? '');
      setPhone(editing.phone);
      setAddress(editing.address ?? '');
      setStatus(editing.status);
      const ids = editing.suppliedProductIds ?? [];
      setSuppliedProductIds(ids);
      const first = materials.find((p) => ids.includes(p.id));
      setSupplyKind(
        first && isPackagingCategorySlug(first.category, first.category)
          ? 'packaging'
          : 'raw_material',
      );
    } else {
      setName('');
      setContactPerson('');
      setPhone('');
      setAddress('');
      setStatus('active');
      setSupplyKind('raw_material');
      setSuppliedProductIds([]);
    }
    setProductSearch('');
  }, [open, editing, materials]);

  const selectable = React.useMemo(() => {
    const q = debouncedProductSearch.trim().toLowerCase();
    return materials
      .filter((p) => matchesSupplyKind(p.category, supplyKind))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  }, [materials, supplyKind, debouncedProductSearch]);

  function setKind(next: SupplyKind) {
    setSupplyKind(next);
    setSuppliedProductIds((prev) =>
      prev.filter((id) => {
        const product = materials.find((p) => p.id === id);
        return product ? matchesSupplyKind(product.category, next) : false;
      }),
    );
    setProductSearch('');
  }

  async function handleSave() {
    if (!name.trim() || !phone.trim()) {
      toast.error('Name and phone are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: phone.trim(),
        address: address.trim() || undefined,
        status,
        suppliedProductIds,
      };
      if (editing) {
        await inventoryApi.updateSupplier(editing.id, payload);
        toast.success('Supplier updated');
      } else {
        await inventoryApi.createSupplier(payload);
        toast.success('Supplier created');
      }
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save supplier');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit supplier' : 'Add supplier'}</DialogTitle>
          <DialogDescription>
            Pick RM or PM, then choose which materials this vendor can supply.
          </DialogDescription>
        </DialogHeader>

        <div className="grid max-h-[min(70vh,36rem)] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          <FormField label="Name" required className="sm:col-span-2">
            <FormInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Supplier name" />
          </FormField>
          <FormField label="Contact person">
            <FormInput
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="Optional"
            />
          </FormField>
          <FormField label="Phone" required>
            <FormInput value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </FormField>
          <FormField label="Status">
            <FormSearchSelect
              value={status}
              onChange={(v) => setStatus(v as 'active' | 'inactive')}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
              searchable={false}
            />
          </FormField>
          <FormField label="Address" className="sm:col-span-2">
            <FormInput value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Optional" />
          </FormField>

          <FormField label="Supplies" required className="sm:col-span-2">
            <div
              role="tablist"
              aria-label="Supply type"
              className="grid grid-cols-2 gap-1 rounded-xl border bg-muted/40 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={supplyKind === 'raw_material'}
                onClick={() => setKind('raw_material')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                  supplyKind === 'raw_material'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
                )}
              >
                <Boxes className="size-3.5" />
                Raw materials
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={supplyKind === 'packaging'}
                onClick={() => setKind('packaging')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                  supplyKind === 'packaging'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
                )}
              >
                <Package className="size-3.5" />
                Packaging
              </button>
            </div>
          </FormField>

          <FormField
            label={supplyKind === 'packaging' ? 'Select packaging' : 'Select raw materials'}
            className="sm:col-span-2"
            hint={`${suppliedProductIds.length} selected`}
          >
            <div className="space-y-2 rounded-xl border p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <FormInput
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder={`Search ${supplyKind === 'packaging' ? 'PM' : 'RM'}…`}
                  className="h-9 pl-8 shadow-none"
                />
              </div>
              <div className="max-h-44 space-y-0.5 overflow-y-auto">
                {selectable.length === 0 ? (
                  <p className="px-1.5 py-3 text-xs text-muted-foreground">
                    No {supplyKind === 'packaging' ? 'packaging' : 'raw materials'} found. Add them
                    from RM/PM Store first.
                  </p>
                ) : (
                  selectable.map((p) => {
                    const checked = suppliedProductIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={cn(
                          'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors',
                          checked ? 'bg-primary/10' : 'hover:bg-muted/60',
                        )}
                      >
                        <input
                          type="checkbox"
                          className="size-3.5 accent-primary"
                          checked={checked}
                          onChange={() => {
                            setSuppliedProductIds((prev) =>
                              checked ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                            );
                          }}
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                        <span className="shrink-0 text-[11px] uppercase text-muted-foreground">
                          {p.primaryBaseUomCode ?? '—'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </FormField>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={saving} onClick={() => void handleSave()}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Create supplier'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SuppliersPage() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounced(search);
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('all');
  const [items, setItems] = React.useState<SupplierListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [materials, setMaterials] = React.useState<InventoryProductListItem[]>([]);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SupplierListItem | null>(null);

  React.useEffect(() => {
    void inventoryApi
      .listProducts({ page: 1, pageSize: 200, filter: 'active', catalog: 'materials' })
      .then((res) => setMaterials(res.items))
      .catch(() => setMaterials([]));
  }, []);

  const load = React.useCallback(() => {
    setLoading(true);
    void inventoryApi
      .listSuppliers({
        search: debouncedSearch.trim() || undefined,
        page: 1,
        pageSize: 200,
      })
      .then((res) => setItems(res.items))
      .catch((error) => {
        setItems([]);
        toast.error(error instanceof Error ? error.message : 'Could not load suppliers');
      })
      .finally(() => setLoading(false));
  }, [debouncedSearch]);

  React.useEffect(() => {
    load();
  }, [load]);

  const filtered = React.useMemo(() => {
    if (statusFilter === 'all') return items;
    return items.filter((s) => s.status === statusFilter);
  }, [items, statusFilter]);

  const paging = useClientPagedRows(filtered, {
    initialPageSize: 10,
    resetKey: `${statusFilter}-${debouncedSearch}-${filtered.length}`,
  });

  const summary = React.useMemo(() => {
    const active = items.filter((s) => s.status === 'active').length;
    const inactive = items.filter((s) => s.status === 'inactive').length;
    const linkedItems = items.reduce((sum, s) => sum + (s.suppliedProductIds?.length ?? 0), 0);
    return { total: items.length, active, inactive, linkedItems };
  }, [items]);

  const filterCounts = React.useMemo(
    () => ({
      all: summary.total,
      active: summary.active,
      inactive: summary.inactive,
    }),
    [summary],
  );

  const materialNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const m of materials) map.set(m.id, m.name);
    return map;
  }, [materials]);

  function suppliesLabel(supplier: SupplierListItem) {
    const ids = supplier.suppliedProductIds ?? [];
    if (!ids.length) return 'No materials linked';
    const names = ids
      .map((id) => materialNameById.get(id))
      .filter((n): n is string => Boolean(n));
    if (!names.length) return `${ids.length} linked item${ids.length === 1 ? '' : 's'}`;
    if (names.length <= 2) return names.join(', ');
    return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
  }

  async function handleDelete(supplier: SupplierListItem) {
    if (supplier.hasPurchases) {
      toast.error(
        'This supplier has been used in purchases and cannot be deleted. Mark inactive instead.',
      );
      return;
    }
    const ok = await confirm({
      title: `Delete ${supplier.name}?`,
      description: 'Only unused suppliers can be removed. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await inventoryApi.deleteSupplier(supplier.id);
      toast.success('Supplier deleted');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete supplier');
    }
  }

  async function toggleStatus(supplier: SupplierListItem) {
    try {
      await inventoryApi.updateSupplier(supplier.id, {
        status: supplier.status === 'active' ? 'inactive' : 'active',
      });
      toast.success(
        supplier.status === 'active' ? 'Supplier marked inactive' : 'Supplier marked active',
      );
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update supplier');
    }
  }

  return (
    <PageShell
      title="Inventory"
      description="Vendors you buy raw materials and packaging from."
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />

        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Suppliers</h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              Who you buy from, and which RM/PM they supply. No payment balances here.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
            <Can permission="inventory.purchase">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setDialogOpen(true);
                }}
              >
                <PackagePlus className="size-3.5" />
                Add supplier
              </Button>
            </Can>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
          <MetricCard
            label="Suppliers"
            hint="All vendors"
            value={String(summary.total)}
            icon={Truck}
            loading={loading}
          />
          <MetricCard
            label="Active"
            hint="Ready for purchase"
            value={String(summary.active)}
            icon={Boxes}
            tone="ok"
            loading={loading}
          />
          <MetricCard
            label="Linked materials"
            hint="RM/PM items assigned to suppliers"
            value={String(summary.linkedItems)}
            icon={Link2}
            loading={loading}
          />
        </div>

        <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden shadow-none')}>
          <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="relative min-w-0 flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <FormInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search supplier…"
                className="h-10 border-border/70 bg-background pl-9 shadow-none"
              />
            </div>
            <div
              className="flex items-center gap-0.5 self-start rounded-xl border border-border/80 bg-transparent p-1 sm:self-auto"
              role="group"
              aria-label="Status filter"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'inactive', label: 'Inactive' },
                ] as const
              ).map((f) => {
                const active = statusFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
                    )}
                  >
                    {f.label}
                    <span
                      className={cn(
                        'tabular-nums text-[10px]',
                        active ? 'text-primary-foreground/80' : 'text-muted-foreground/80',
                      )}
                    >
                      {filterCounts[f.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <CardContent className="p-0">
            {loading ? (
              <div className="space-y-2 p-4 sm:p-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-muted/50" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex min-h-[18rem] items-center justify-center p-8">
                <EmptyState
                  title="No suppliers yet"
                  description="Add a vendor and link RM or PM items they can supply."
                  compact
                />
              </div>
            ) : (
              <>
                <div className="custom-scrollbar max-h-[min(64vh,38rem)] overflow-auto">
                  <table className="w-full min-w-[44rem] text-sm">
                    <thead className="sticky top-0 z-10 border-b bg-muted/40 backdrop-blur supports-[backdrop-filter]:bg-muted/30">
                      <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3 font-semibold sm:px-5">Supplier</th>
                        <th className="px-3 py-3 font-semibold">Contact</th>
                        <th className="px-3 py-3 font-semibold">Supplies</th>
                        <th className="px-3 py-3 font-semibold">Status</th>
                        <th className="px-3 py-3 pr-4 font-semibold sm:pr-5" />
                      </tr>
                    </thead>
                    <tbody>
                      {paging.pageRows.map((s) => (
                        <tr
                          key={s.id}
                          className="border-b border-border/40 transition-colors last:border-0 hover:bg-muted/20"
                        >
                          <td className="px-4 py-3.5 sm:px-5">
                            <div className="min-w-0">
                              <div className="truncate text-[15px] font-semibold tracking-tight">
                                {s.name}
                              </div>
                              {s.address ? (
                                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                  {s.address}
                                </div>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 text-sm">
                                <UserRound className="size-3.5 text-muted-foreground" />
                                <span className="truncate">{s.contactPerson || '—'}</span>
                              </div>
                              <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                                <Phone className="size-3 text-muted-foreground" />
                                {s.phone}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="max-w-[16rem] truncate text-sm" title={suppliesLabel(s)}>
                              {suppliesLabel(s)}
                            </div>
                            {(s.suppliedProductIds?.length ?? 0) > 0 ? (
                              <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                                {s.suppliedProductIds.length} linked
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-3.5">
                            <Badge variant={s.status === 'active' ? 'default' : 'secondary'}>
                              {s.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-3.5 pr-4 sm:pr-5">
                            <Can permission="inventory.purchase">
                              <div className="flex flex-wrap justify-end gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setEditing(s);
                                    setDialogOpen(true);
                                  }}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => void toggleStatus(s)}
                                >
                                  {s.status === 'active' ? 'Deactivate' : 'Activate'}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={s.hasPurchases}
                                  title={
                                    s.hasPurchases
                                      ? 'Used in purchases — cannot delete'
                                      : 'Delete unused supplier'
                                  }
                                  onClick={() => void handleDelete(s)}
                                >
                                  Delete
                                </Button>
                              </div>
                            </Can>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {paging.showPagination ? (
                  <div className="border-t px-2 py-2">
                    <CrmDataTablePagination
                      page={paging.page}
                      pageSize={paging.pageSize}
                      total={paging.total}
                      pageSizeOptions={paging.pageSizeOptions}
                      onPageChange={paging.setPage}
                      onPageSizeChange={paging.setPageSize}
                      className="border-0 bg-transparent px-2 py-0 shadow-none"
                    />
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <SupplierDialog
        open={dialogOpen}
        editing={editing}
        materials={materials}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(null);
        }}
        onSaved={load}
      />
      {confirmDialog}
    </PageShell>
  );
}

/** Back-compat for older imports. */
export const SuppliersListShell = SuppliersPage;
