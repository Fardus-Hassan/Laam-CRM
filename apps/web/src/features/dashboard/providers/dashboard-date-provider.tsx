'use client';

import * as React from 'react';
import type { DateRange } from 'react-day-picker';

import { widgetDefaultDateRange } from '@/features/dashboard/lib/widget-default-dates';
import type { DateRangeApply } from '@/components/date-range/date-range-picker';
import {
  getDefaultDateRange,
  toISODateRange,
} from '@/lib/date-range';

type ClockWindow = {
  timeFrom?: string;
  timeTo?: string;
};

type WidgetOverride = {
  range?: DateRange;
  websiteStoreIds?: string[];
  timeFrom?: string;
  timeTo?: string;
};

type DashboardDateStore = {
  range: DateRange;
  setRange: (range: DateRange | undefined, apply?: DateRangeApply) => void;
  clock: ClockWindow;
  isoRange: { from: string; to: string } | null;
  websiteStoreIds: string[];
  setWebsiteStoreIds: (ids: string[]) => void;
  widgetOverrides: Record<string, WidgetOverride>;
  setWidgetOverride: (widgetId: string, patch: WidgetOverride | null) => void;
};

const DashboardDateStoreContext =
  React.createContext<DashboardDateStore | null>(null);

const DashboardWidgetIdContext = React.createContext<string | null>(null);

export function DashboardWidgetScope({
  widgetId,
  children,
}: {
  widgetId: string;
  children: React.ReactNode;
}) {
  return (
    <DashboardWidgetIdContext.Provider value={widgetId}>
      {children}
    </DashboardWidgetIdContext.Provider>
  );
}

export function DashboardDateProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [range, setRangeState] = React.useState<DateRange>(getDefaultDateRange);
  const [clock, setClock] = React.useState<ClockWindow>({});
  const [websiteStoreIds, setWebsiteStoreIds] = React.useState<string[]>([]);
  const [widgetOverrides, setWidgetOverrides] = React.useState<
    Record<string, WidgetOverride>
  >({});

  const setRange = React.useCallback((next: DateRange | undefined, apply?: DateRangeApply) => {
    if (next?.from) {
      setRangeState(next);
      setClock(
        apply?.preset === 'hourly' && apply.timeFrom && apply.timeTo
          ? { timeFrom: apply.timeFrom, timeTo: apply.timeTo }
          : {},
      );
    }
  }, []);

  const isoRange = React.useMemo(() => toISODateRange(range), [range]);

  const setWidgetOverride = React.useCallback(
    (widgetId: string, patch: WidgetOverride | null) => {
      setWidgetOverrides((prev) => {
        if (patch === null) {
          if (!(widgetId in prev)) return prev;
          const next = { ...prev };
          delete next[widgetId];
          return next;
        }
        const merged = { ...prev[widgetId], ...patch };
        if (merged.range === undefined && merged.websiteStoreIds === undefined) {
          const next = { ...prev };
          delete next[widgetId];
          return next;
        }
        return { ...prev, [widgetId]: merged };
      });
    },
    [],
  );

  const value = React.useMemo(
    () => ({
      range,
      setRange,
      clock,
      isoRange,
      websiteStoreIds,
      setWebsiteStoreIds,
      widgetOverrides,
      setWidgetOverride,
    }),
    [range, setRange, clock, isoRange, websiteStoreIds, widgetOverrides, setWidgetOverride],
  );

  return (
    <DashboardDateStoreContext.Provider value={value}>
      {children}
    </DashboardDateStoreContext.Provider>
  );
}

export function useDashboardDate() {
  const store = React.useContext(DashboardDateStoreContext);
  if (!store) {
    throw new Error('useDashboardDate must be used within DashboardDateProvider');
  }
  const widgetId = React.useContext(DashboardWidgetIdContext);
  const override = widgetId ? store.widgetOverrides[widgetId] : undefined;
  const presetRange = React.useMemo(
    () => (widgetId ? widgetDefaultDateRange(widgetId) : null),
    [widgetId],
  );
  const range = override?.range ?? presetRange ?? store.range;
  const websiteStoreIds = override?.websiteStoreIds ?? store.websiteStoreIds;
  const timeFrom = override?.range ? override.timeFrom : presetRange ? undefined : store.clock.timeFrom;
  const timeTo = override?.range ? override.timeTo : presetRange ? undefined : store.clock.timeTo;
  const isoRange = React.useMemo(() => toISODateRange(range), [range]);

  const setWidgetRange = React.useCallback(
    (next: DateRange | undefined, apply?: DateRangeApply) => {
      if (!widgetId || !next?.from) return;
      const hourly = apply?.preset === 'hourly' && apply.timeFrom && apply.timeTo;
      store.setWidgetOverride(widgetId, {
        range: { from: next.from, to: next.to ?? next.from },
        timeFrom: hourly ? apply.timeFrom : undefined,
        timeTo: hourly ? apply.timeTo : undefined,
      });
    },
    [store, widgetId],
  );

  const setWidgetWebsiteStoreIds = React.useCallback(
    (ids: string[]) => {
      if (!widgetId) return;
      store.setWidgetOverride(widgetId, { websiteStoreIds: ids });
    },
    [store, widgetId],
  );

  const clearWidgetFilters = React.useCallback(() => {
    if (!widgetId) return;
    store.setWidgetOverride(widgetId, null);
  }, [store, widgetId]);

  return {
    range,
    setRange: store.setRange,
    isoRange,
    timeFrom,
    timeTo,
    websiteStoreIds,
    setWebsiteStoreIds: store.setWebsiteStoreIds,
    widgetId,
    dateOverridden: Boolean(override?.range),
    websiteOverridden: override?.websiteStoreIds !== undefined,
    setWidgetRange,
    setWidgetWebsiteStoreIds,
    clearWidgetFilters,
  };
}

export function useDashboardWidgetId() {
  return React.useContext(DashboardWidgetIdContext);
}
