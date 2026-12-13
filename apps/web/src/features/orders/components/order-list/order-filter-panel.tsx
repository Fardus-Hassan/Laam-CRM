'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import type { TenantUser } from '@laam/types';
import { UNASSIGNED_EMPLOYEE_FILTER } from '@laam/types';

import { CollapsibleSection } from '@/components/form/collapsible-section';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type {
  OrderListQuery,
  OrderSource,
  PaymentStatus,
  OrderStatusType,
} from '@laam/types';
import { ORDER_SOURCE_LABELS } from '@/features/orders/config/order-status';
import { getOrderStatusSelectOptions } from '@/features/orders/lib/order-status-hierarchy';
import { ordersApi } from '@/features/orders/api/orders-api';
import { ORDER_SECTION_GRID_GAP } from '@/features/orders/components/create-order/section-layout';
import {
  loadOrderFilterPresets,
  saveOrderFilterPreset,
} from '@/features/orders/lib/order-filter-presets';
import {
  buildCourierStatusFilterOptions,
  parseCourierStatusFilterValue,
} from '@/features/orders/lib/courier-status-filter-options';
import { useConnectedCouriers } from '@/features/courier/hooks/use-connected-couriers';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import {
  useWebsiteStores,
  websiteStoreOptions,
} from '@/features/settings/hooks/use-website-stores';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import {
  detectDateRangePreset,
  presetToOrderQuery,
  rangeFromISO,
  resolvePresetToRange,
  type DateRangePresetId,
} from '@/lib/date-range';
import { cn } from '@/lib/utils';

export type OrderFilterValues = Pick<
  OrderListQuery,
  | 'source'
  | 'employee'
  | 'district'
  | 'excludeDistrict'
  | 'excludeStatus'
  | 'excludeSource'
  | 'excludeCourier'
  | 'websiteStoreIds'
  | 'utmProperty'
  | 'utmValue'
  | 'recoveredFromIncomplete'
  | 'paymentStatus'
  | 'courier'
  | 'courierStatusSlug'
  | 'product'
  | 'productId'
  | 'amountMin'
  | 'amountMax'
  | 'pathaoCity'
  | 'pathaoZone'
  | 'noteStatus'
  | 'dateRange'
  | 'dateFrom'
  | 'dateTo'
  | 'createdTimeFrom'
  | 'createdTimeTo'
  | 'courierDateRange'
  | 'courierDateFrom'
  | 'courierDateTo'
  | 'courierTimeFrom'
  | 'courierTimeTo'
  | 'staleHours'
  | 'repeatCustomer'
  | 'outcome'
  | 'courierSubmitFailed'
> & { status?: OrderStatusType };

const EMPTY_FILTERS: OrderFilterValues = {
  source: undefined,
  employee: undefined,
  district: undefined,
  excludeDistrict: undefined,
  excludeStatus: undefined,
  excludeSource: undefined,
  excludeCourier: undefined,
  websiteStoreIds: undefined,
  utmProperty: undefined,
  utmValue: undefined,
  recoveredFromIncomplete: undefined,
  paymentStatus: undefined,
  courier: undefined,
  courierStatusSlug: undefined,
  product: undefined,
  productId: undefined,
  amountMin: undefined,
  amountMax: undefined,
  pathaoCity: undefined,
  pathaoZone: undefined,
  noteStatus: undefined,
  dateRange: 'all_time',
  dateFrom: undefined,
  dateTo: undefined,
  createdTimeFrom: undefined,
  createdTimeTo: undefined,
  courierDateRange: 'all_time',
  courierDateFrom: undefined,
  courierDateTo: undefined,
  staleHours: undefined,
  repeatCustomer: undefined,
  outcome: undefined,
  courierSubmitFailed: undefined,
  status: undefined,
};

const UTM_PROPERTY_OPTIONS = [
  { value: '', label: 'Property' },
  { value: 'utm_id', label: 'utm_id' },
  { value: 'utm_campaign', label: 'utm_campaign' },
  { value: 'utm_source', label: 'utm_source' },
  { value: 'utm_medium', label: 'utm_medium' },
  { value: 'utm_content', label: 'utm_content' },
];

const RECOVERY_OPTIONS = [
  { value: '', label: 'All orders' },
  { value: 'recovered', label: 'Recovered from Incomplete' },
];

type OrderFilterPanelProps = {
  values: OrderFilterValues;
  onChange: (values: OrderFilterValues) => void;
  onClear?: () => void;
  hideStatus?: boolean;
  /** Incomplete queue: rows are not orders yet, so recovery does not apply. */
  hideRecovered?: boolean;
  search?: string;
  /** Floating popover chrome (header + scroll). Default: inline collapsible. */
  variant?: 'inline' | 'popover';
  onClose?: () => void;
  /** When true, panel stays open until X / outside click. */
  pinned?: boolean;
};

export function OrderFilterPanel({
  values,
  onChange,
  onClear,
  hideStatus,
  hideRecovered,
  search,
  variant = 'inline',
  onClose,
  pinned = false,
}: OrderFilterPanelProps) {
  const [presets, setPresets] = React.useState(loadOrderFilterPresets);
  const [presetName, setPresetName] = React.useState('');
  const [teamUsers, setTeamUsers] = React.useState<TenantUser[]>([]);
  const [courierStatusOptions, setCourierStatusOptions] = React.useState<
    Array<{ value: string; label: string }>
  >(() =>
    buildCourierStatusFilterOptions([], []).map((o) => ({
      value: o.value,
      label: o.label,
    })),
  );
  const [districtOptions, setDistrictOptions] = React.useState<
    Array<{ value: string; label: string }>
  >([]);
  const [pathaoCityOptions, setPathaoCityOptions] = React.useState<
    Array<{ value: string; label: string }>
  >([]);
  const [pathaoZoneOptions, setPathaoZoneOptions] = React.useState<
    Array<{ value: string; label: string }>
  >([]);
  const [productOptions, setProductOptions] = React.useState<
    Array<{ value: string; label: string }>
  >([]);
  const { connected, isProviderConnected } = useConnectedCouriers();
  const websiteStores = useWebsiteStores();
  const websiteStoreFilterOptions = React.useMemo(
    () => websiteStoreOptions(websiteStores),
    [websiteStores],
  );
  const showPathao = isProviderConnected('pathao');
  const showCarrybee = isProviderConnected('carrybee');
  const courierFilterOptions = React.useMemo(
    () => [
      { value: '', label: 'All' },
      ...connected.map((c) => ({ value: c.id, label: c.label })),
    ],
    [connected],
  );

  React.useEffect(() => {
    let cancelled = false;
    void rbacApi
      .listUsers('')
      .then((list) => {
        if (!cancelled) setTeamUsers(list.filter((u) => u.status === 'active'));
      })
      .catch(() => {
        if (!cancelled) setTeamUsers([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void ordersApi
      .getFormOptions()
      .then((opts) => {
        if (cancelled) return;
        setDistrictOptions(opts.districts ?? []);
        setPathaoCityOptions(opts.pathaoCities ?? []);
        setPathaoZoneOptions(opts.pathaoZones ?? []);
      })
      .catch(() => {
        if (cancelled) return;
        setDistrictOptions([]);
        setPathaoCityOptions([]);
        setPathaoZoneOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void import('@/features/inventory/api/inventory-api')
      .then((m) =>
        m.inventoryApi.listProducts({ page: 1, pageSize: 200, catalog: 'sellable' }),
      )
      .then((res) => {
        if (cancelled) return;
        setProductOptions(
          (res.items ?? []).map((product) => ({
            value: product.id,
            label: product.sku
              ? `${product.name} (${product.sku})`
              : product.name,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setProductOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void Promise.all([
      import('@/features/settings/api/pathao-settings-api').then((m) =>
        m.pathaoSettingsApi.listStatusMaps().catch(() => []),
      ),
      import('@/features/settings/api/carrybee-settings-api').then((m) =>
        m.carrybeeSettingsApi.listStatusMaps().catch(() => []),
      ),
    ])
      .then(([pathaoMaps, carrybeeMaps]) => {
        if (cancelled) return;
        const options = buildCourierStatusFilterOptions(
          pathaoMaps,
          carrybeeMaps,
        );
        setCourierStatusOptions(
          options.map((o) => ({ value: o.value, label: o.label })),
        );
      })
      .catch(() => {
        if (cancelled) return;
        const options = buildCourierStatusFilterOptions([], []);
        setCourierStatusOptions(
          options.map((o) => ({ value: o.value, label: o.label })),
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function patch(next: Partial<OrderFilterValues>) {
    onChange({ ...values, ...next });
  }

  function handleSavePreset() {
    if (!presetName.trim()) {
      toast.error('Enter a preset name');
      return;
    }
    const id = `preset-${Date.now()}`;
    const filters: Record<string, string> = {};
    for (const [key, val] of Object.entries(values)) {
      if (val) filters[key] = String(val);
    }
    if (search?.trim()) {
      filters.search = search.trim();
    }
    const next = saveOrderFilterPreset({
      id,
      name: presetName.trim(),
      filters,
      createdAt: new Date().toISOString(),
    });
    setPresets(next);
    setPresetName('');
    toast.success('Filter preset saved');
  }

  function handleLoadPreset(presetId: string) {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    onChange({ ...EMPTY_FILTERS, ...(preset.filters as OrderFilterValues) });
    toast.success(`Loaded preset: ${preset.name}`);
  }

  const statusOptions = getOrderStatusSelectOptions();

  const sourceOptions = Object.entries(ORDER_SOURCE_LABELS).map(
    ([value, label]) => ({
      value,
      label,
    }),
  );

  const employeeOptions = [
    ...teamUsers.map((u) => ({
      value: u.name,
      label: u.email ? `${u.name} · ${u.email}` : u.name,
    })),
    { value: UNASSIGNED_EMPLOYEE_FILTER, label: 'Unassigned (no agent)' },
  ];

  const fields = (
    <div
      className={cn(
        'grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
        ORDER_SECTION_GRID_GAP,
      )}
    >
      <FormField label="Order Created At">
        <DateRangePicker
          align="start"
          fullWidth
          placeholder="All Time"
          value={
            rangeFromISO(values.dateFrom, values.dateTo) ??
            (values.dateRange &&
            values.dateRange !== 'all_time' &&
            values.dateRange !== 'custom'
              ? resolvePresetToRange(values.dateRange as DateRangePresetId)
              : undefined)
          }
          preset={(values.dateRange as DateRangePresetId) ?? 'all_time'}
          enableCustomTime
          timeFrom={values.createdTimeFrom}
          timeTo={values.createdTimeTo}
          onChange={(range, apply) => {
            const preset = apply?.preset ?? detectDateRangePreset(range);
            const q = presetToOrderQuery(preset, range);
            const timed = preset === 'hourly' || preset === 'custom';
            patch({
              dateRange: q.dateRange as OrderFilterValues['dateRange'],
              dateFrom: q.dateFrom,
              dateTo: q.dateTo,
              createdTimeFrom: timed ? apply?.timeFrom : undefined,
              createdTimeTo: timed ? apply?.timeTo : undefined,
            });
          }}
        />
      </FormField>
      <FormField label="Courier Submitted At">
        <DateRangePicker
          align="start"
          fullWidth
          placeholder="All Time"
          value={
            rangeFromISO(values.courierDateFrom, values.courierDateTo) ??
            (values.courierDateRange &&
            values.courierDateRange !== 'all_time' &&
            values.courierDateRange !== 'custom'
              ? resolvePresetToRange(
                  values.courierDateRange as DateRangePresetId,
                )
              : undefined)
          }
          preset={(values.courierDateRange as DateRangePresetId) ?? 'all_time'}
          timeFrom={values.courierTimeFrom}
          timeTo={values.courierTimeTo}
          onChange={(range, apply) => {
            const preset = apply?.preset ?? detectDateRangePreset(range);
            const q = presetToOrderQuery(preset, range);
            patch({
              courierDateRange:
                q.dateRange as OrderFilterValues['courierDateRange'],
              courierDateFrom: q.dateFrom,
              courierDateTo: q.dateTo,
              courierTimeFrom: preset === 'hourly' ? apply?.timeFrom : undefined,
              courierTimeTo: preset === 'hourly' ? apply?.timeTo : undefined,
            });
          }}
        />
      </FormField>
      {!hideStatus ? (
        <FormField label="Status">
          <div className="space-y-1.5">
            <FormSearchSelect
              value={values.status ?? ''}
              onChange={(status) =>
                patch({
                  status: (status || undefined) as OrderStatusType | undefined,
                })
              }
              options={statusOptions}
              placeholder="All"
            />
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                checked={Boolean(values.excludeStatus)}
                onCheckedChange={(checked) =>
                  patch({ excludeStatus: checked === true ? true : undefined })
                }
                disabled={!values.status}
              />
              Exclude this status
            </label>
          </div>
        </FormField>
      ) : null}
      <FormField label="Order Source">
        <div className="space-y-1.5">
          <FormSearchSelect
            value={values.source ?? ''}
            onChange={(source) =>
              patch({
                source: (source || undefined) as OrderSource | undefined,
              })
            }
            options={sourceOptions}
            placeholder="All"
          />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={Boolean(values.excludeSource)}
              onCheckedChange={(checked) =>
                patch({ excludeSource: checked === true ? true : undefined })
              }
              disabled={!values.source}
            />
            Exclude this source
          </label>
        </div>
      </FormField>
      {hideRecovered ? null : (
        <FormField label="Recovery">
          <FormSearchSelect
            value={values.recoveredFromIncomplete ? 'recovered' : ''}
            onChange={(v) =>
              patch({
                recoveredFromIncomplete: v === 'recovered' ? true : undefined,
              })
            }
            options={RECOVERY_OPTIONS}
            placeholder="All orders"
            searchable={false}
          />
        </FormField>
      )}
      {websiteStoreFilterOptions.length ? (
        <FormField label="Website / Store">
          <FormMultiSelect
            value={
              values.websiteStoreIds ? values.websiteStoreIds.split(',') : []
            }
            onChange={(ids) =>
              patch({ websiteStoreIds: ids.length ? ids.join(',') : undefined })
            }
            options={websiteStoreFilterOptions}
            placeholder="All sites"
            searchPlaceholder="Search sites…"
          />
        </FormField>
      ) : null}
      <FormField label="UTM">
        <div className="grid grid-cols-2 gap-2">
          <FormSelect
            value={values.utmProperty ?? ''}
            onChange={(utmProperty) =>
              patch({
                utmProperty: utmProperty || undefined,
                ...(utmProperty ? {} : { utmValue: undefined }),
              })
            }
            options={UTM_PROPERTY_OPTIONS}
            placeholder="Property"
          />
          <FormInput
            value={values.utmValue ?? ''}
            onChange={(event) =>
              patch({ utmValue: event.target.value || undefined })
            }
            placeholder="Value"
            disabled={!values.utmProperty}
          />
        </div>
      </FormField>
      <FormField label="Employee">
        <FormSearchSelect
          value={values.employee ?? ''}
          onChange={(employee) => patch({ employee: employee || undefined })}
          options={employeeOptions}
          placeholder={teamUsers.length ? 'All' : 'No team members'}
        />
      </FormField>
      <FormField label="District">
        <div className="space-y-1.5">
          <FormSearchSelect
            value={values.district ?? ''}
            onChange={(district) => patch({ district: district || undefined })}
            options={districtOptions}
            placeholder={districtOptions.length ? 'All' : 'No districts yet'}
          />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={Boolean(values.excludeDistrict)}
              onCheckedChange={(checked) =>
                patch({ excludeDistrict: checked === true ? true : undefined })
              }
              disabled={!values.district}
            />
            Exclude this district
          </label>
        </div>
      </FormField>
      <FormField label="Courier">
        <div className="space-y-1.5">
          <FormSelect
            value={values.courier ?? ''}
            onChange={(courier) => patch({ courier: courier || undefined })}
            options={courierFilterOptions}
            placeholder="All"
          />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={Boolean(values.excludeCourier)}
              onCheckedChange={(checked) =>
                patch({ excludeCourier: checked === true ? true : undefined })
              }
              disabled={!values.courier}
            />
            Exclude this courier
          </label>
        </div>
      </FormField>
      {connected.length ? (
        <FormField label="Courier status">
          <FormSearchSelect
            value={
              values.courierStatusSlug
                ? values.courier === 'pathao' || values.courier === 'carrybee'
                  ? `${values.courier}:${values.courierStatusSlug}`
                  : values.courierStatusSlug
                : ''
            }
            onChange={(raw) => {
              if (!raw) {
                patch({ courierStatusSlug: undefined });
                return;
              }
              const parsed = parseCourierStatusFilterValue(raw);
              patch({
                courierStatusSlug: parsed.slug,
                ...(parsed.provider ? { courier: parsed.provider } : {}),
              });
            }}
            options={[
              { value: '', label: 'All' },
              ...courierStatusOptions.filter((o) => {
                if (o.value.startsWith('pathao:')) return showPathao;
                if (o.value.startsWith('carrybee:')) return showCarrybee;
                return true;
              }),
            ]}
            placeholder="All"
            searchPlaceholder={`Search ${connected.map((c) => c.label).join(' or ')}…`}
          />
        </FormField>
      ) : null}
      {showPathao ? (
        <>
          <FormField label="Pathao city">
            <FormSearchSelect
              value={values.pathaoCity ?? ''}
              onChange={(pathaoCity) =>
                patch({ pathaoCity: pathaoCity || undefined })
              }
              options={pathaoCityOptions}
              placeholder={
                pathaoCityOptions.length ? 'All' : 'No Pathao cities yet'
              }
            />
          </FormField>
          <FormField label="Pathao zone">
            <FormSearchSelect
              value={values.pathaoZone ?? ''}
              onChange={(pathaoZone) =>
                patch({ pathaoZone: pathaoZone || undefined })
              }
              options={pathaoZoneOptions}
              placeholder={
                pathaoZoneOptions.length ? 'All' : 'No Pathao zones yet'
              }
            />
          </FormField>
        </>
      ) : null}
      <FormField label="Payment Status">
        <FormSelect
          value={values.paymentStatus ?? ''}
          onChange={(paymentStatus) =>
            patch({
              paymentStatus: (paymentStatus || undefined) as
                | PaymentStatus
                | undefined,
            })
          }
          options={[
            { value: '', label: 'All' },
            { value: 'cod', label: 'COD' },
            { value: 'paid', label: 'Paid' },
            { value: 'partial', label: 'Partial' },
          ]}
          placeholder="All"
        />
      </FormField>
      <FormField label="Order note">
        <FormSelect
          value={values.noteStatus ?? 'all'}
          onChange={(noteStatus) =>
            patch({
              noteStatus:
                noteStatus === 'all'
                  ? undefined
                  : (noteStatus as 'has_note' | 'no_note'),
            })
          }
          options={[
            { value: 'all', label: 'All' },
            { value: 'has_note', label: 'Has note' },
            { value: 'no_note', label: 'No note' },
          ]}
          searchable={false}
        />
      </FormField>
      <FormField label="Amount min">
        <FormInput
          type="number"
          min={0}
          value={values.amountMin ?? ''}
          onChange={(event) =>
            patch({
              amountMin:
                event.target.value === ''
                  ? undefined
                  : Number(event.target.value),
            })
          }
          placeholder="0"
        />
      </FormField>
      <FormField label="Amount max">
        <FormInput
          type="number"
          min={0}
          value={values.amountMax ?? ''}
          onChange={(event) =>
            patch({
              amountMax:
                event.target.value === ''
                  ? undefined
                  : Number(event.target.value),
            })
          }
          placeholder="Any"
        />
      </FormField>
      <FormField label="Product (catalog)" className="sm:col-span-2">
        <FormSearchSelect
          value={values.productId ?? ''}
          onChange={(productId) =>
            patch({
              productId: productId || undefined,
              product: undefined,
            })
          }
          options={productOptions}
          placeholder="Select product…"
        />
      </FormField>
      <FormField label="Product name contains" className="sm:col-span-2">
        <FormInput
          value={values.product ?? ''}
          onChange={(event) =>
            patch({
              product: event.target.value || undefined,
              productId: undefined,
            })
          }
          placeholder="Search product name"
        />
      </FormField>
    </div>
  );

  const footer = (
    <div className="flex flex-wrap items-end gap-2">
      <Button type="button" size="sm" variant="outline" onClick={onClear}>
        Reset
      </Button>
      <div className="flex min-w-0 flex-1 flex-wrap items-end gap-2 sm:min-w-[220px]">
        <FormField label="Save as view" className="min-w-[120px] flex-1">
          <FormInput
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="View name"
          />
        </FormField>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={handleSavePreset}
        >
          Save
        </Button>
      </div>
      {presets.length > 0 ? (
        <FormField label="Load view">
          <FormSelect
            value=""
            onChange={(id) => {
              if (id) handleLoadPreset(id);
            }}
            options={[
              { value: '', label: 'Choose…' },
              ...presets.map((p) => ({ value: p.id, label: p.name })),
            ]}
            searchable={false}
          />
        </FormField>
      ) : null}
    </div>
  );

  if (variant === 'popover') {
    return (
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/70 px-3 py-2.5 sm:px-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Advanced Filters</p>
            <p className="text-[11px] text-muted-foreground">
              {pinned
                ? 'Pinned — close with × or click outside'
                : 'Hover to peek · click Filters to pin'}
            </p>
          </div>
          {onClose ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8 shrink-0"
              onClick={onClose}
              aria-label="Close filters"
            >
              <X className="size-4" />
            </Button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4">
          {fields}
        </div>
        <div className="shrink-0 border-t border-border/70 bg-muted/20 px-3 py-2.5 sm:px-4">
          {footer}
        </div>
      </div>
    );
  }

  return (
    <CollapsibleSection title="Filtering" defaultOpen={false}>
      {fields}
      <div className="mt-3">{footer}</div>
    </CollapsibleSection>
  );
}

export { EMPTY_FILTERS };
