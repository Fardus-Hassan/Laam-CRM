'use client';

import * as React from 'react';
import type { DateRange } from 'react-day-picker';

import { widgetDefaultDateRange } from '@/features/dashboard/lib/widget-default-dates';
import {
  getDefaultDateRange,
  toISODateRange,
} from '@/lib/date-range';

type WidgetOverride = {
  range?: DateRange;
  websiteStoreIds?: string[];
};

type DashboardDateStore = {
  range: DateRange;
  setRange: (range: DateRange | undefined) => void;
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
  const [websiteStoreIds, setWebsiteStoreIds] = React.useState<string[]>([]);
  const [widgetOverrides, setWidgetOverrides] = React.useState<
    Record<string, WidgetOverride>
  >({});

  const setRange = React.useCallback((next: DateRange | undefined) => {
    if (next?.from) {
      setRangeState(next);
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
      isoRange,
      websiteStoreIds,
      setWebsiteStoreIds,
      widgetOverrides,
      setWidgetOverride,
    }),
    [range, setRange, isoRange, websiteStoreIds, widgetOverrides, setWidgetOverride],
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
  const isoRange = React.useMemo(() => toISODateRange(range), [range]);

  const setWidgetRange = React.useCallback(
    (next: DateRange | undefined) => {
      if (!widgetId || !next?.from) return;
      store.setWidgetOverride(widgetId, {
        range: { from: next.from, to: next.to ?? next.from },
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
