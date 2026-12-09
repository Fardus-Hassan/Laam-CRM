'use client';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { SAMPLE_WEBSITE_STORES } from '@/features/dashboard/data/sample-order-status-chart';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import {
  useWebsiteStores,
  websiteStoreOptions,
} from '@/features/settings/hooks/use-website-stores';

export function DashboardFilterBar() {
  const { range, setRange, timeFrom, timeTo, websiteStoreIds, setWebsiteStoreIds } =
    useDashboardDate();
  const stores = useWebsiteStores();
  const liveStores = websiteStoreOptions(stores);
  const storeOptions =
    liveStores.length > 0
      ? liveStores
      : SAMPLE_WEBSITE_STORES.map((store) => ({
          value: store.id,
          label: store.name,
        }));

  return (
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
      <FormMultiSelect
        value={websiteStoreIds}
        onChange={setWebsiteStoreIds}
        options={storeOptions}
        placeholder="All websites"
        searchable
        portal
        className="w-full sm:w-[14rem]"
      />
      <DateRangePicker
        value={range}
        onChange={setRange}
        preset={timeFrom && timeTo ? 'hourly' : undefined}
        timeFrom={timeFrom}
        timeTo={timeTo}
        align="end"
        className="w-full sm:w-auto"
      />
    </div>
  );
}
