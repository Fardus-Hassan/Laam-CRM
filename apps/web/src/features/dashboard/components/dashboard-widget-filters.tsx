'use client';

import type { ReactNode } from 'react';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { SAMPLE_WEBSITE_STORES } from '@/features/dashboard/data/sample-order-status-chart';
import { widgetFilterCaps } from '@/features/dashboard/lib/dashboard-widget-filters';
import { widgetDefaultDatePreset } from '@/features/dashboard/lib/widget-default-dates';
import {
  useDashboardDate,
  useDashboardWidgetId,
} from '@/features/dashboard/providers/dashboard-date-provider';
import {
  useWebsiteStores,
  websiteStoreOptions,
} from '@/features/settings/hooks/use-website-stores';
import { cn } from '@/lib/utils';

const COMPACT_CONTROL =
  'h-7 w-[9.75rem] px-2 text-[11px] leading-none sm:w-[11rem]';

export function DashboardWidgetFilters() {
  const widgetId = useDashboardWidgetId();
  const caps = widgetFilterCaps(widgetId);
  const {
    range,
    websiteStoreIds,
    timeFrom,
    timeTo,
    dateOverridden,
    websiteOverridden,
    setWidgetRange,
    setWidgetWebsiteStoreIds,
    clearWidgetFilters,
  } = useDashboardDate();
  const stores = useWebsiteStores();
  const liveStores = websiteStoreOptions(stores);
  const storeOptions =
    liveStores.length > 0
      ? liveStores
      : SAMPLE_WEBSITE_STORES.map((store) => ({
          value: store.id,
          label: store.name,
        }));

  if (!caps) return null;

  const custom = dateOverridden || websiteOverridden;
  const ownDateDefault = Boolean(widgetDefaultDatePreset(widgetId));

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-col items-stretch gap-1 sm:flex-row sm:items-center">
        {caps.website ? (
          <FormMultiSelect
            value={websiteStoreIds}
            onChange={setWidgetWebsiteStoreIds}
            options={storeOptions}
            placeholder="All websites"
            searchable
            portal
            className={cn(
              COMPACT_CONTROL,
              websiteOverridden && 'border-primary/60',
            )}
          />
        ) : null}
        {caps.date ? (
          <DateRangePicker
            value={range}
            onChange={setWidgetRange}
            preset={timeFrom && timeTo ? 'hourly' : undefined}
            timeFrom={timeFrom}
            timeTo={timeTo}
            align="end"
            allowAllTime={false}
            className={cn(
              COMPACT_CONTROL,
              dateOverridden && 'border-primary/60',
            )}
          />
        ) : null}
      </div>
      {custom ? (
        <button
          type="button"
          className="text-[10px] font-medium text-primary hover:underline"
          onClick={clearWidgetFilters}
        >
          {ownDateDefault ? 'Reset' : 'Use dashboard filter'}
        </button>
      ) : null}
    </div>
  );
}

export function WidgetFilterAction({ extra }: { extra?: ReactNode }) {
  const widgetId = useDashboardWidgetId();
  const caps = widgetFilterCaps(widgetId);
  if (!caps && !extra) return null;
  return (
    <div className="flex flex-wrap items-start justify-end gap-2">
      <DashboardWidgetFilters />
      {extra}
    </div>
  );
}
