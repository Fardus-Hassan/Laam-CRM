'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ReportViewId } from '@laam/types';
import { endOfDay, startOfDay, subDays } from 'date-fns';
import { RefreshCw, Search } from 'lucide-react';
import type { DateRange } from 'react-day-picker';

import { Can } from '@/components/auth/can';
import { CrmPageActions } from '@/features/crm/components/crm-page-actions';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { ReportContent } from '@/features/reports/components/report-content';
import {
  DEFAULT_REPORT_VIEW,
  REPORT_CATEGORIES,
  REPORT_VIEWS,
  getReportView,
} from '@/features/reports/config/report-views';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { hasPermission } from '@laam/types';
import { ORDER_PAGE_GAP } from '@/features/orders/components/create-order/section-layout';
import { reportRangeKey, reportsApi } from '@/features/reports/api/reports-api';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import {
  formatDateRangeLabel,
  rangeFromISO,
  resolvePresetToRange,
  toISODateRange,
} from '@/lib/date-range';
import { ExportMenu } from '@/components/export-menu';
import {
  downloadTable,
  type ReportBrand,
  type TableExportFormat,
} from '@/lib/export-csv';
import { cn } from '@/lib/utils';

/** Old `?period=` links still open on the matching range. */
function legacyPeriodRange(
  period: string | null | undefined,
): DateRange | undefined {
  switch (period) {
    case '7d':
      return resolvePresetToRange('last_7');
    case '30d':
      return resolvePresetToRange('last_30');
    case '90d':
      return {
        from: startOfDay(subDays(new Date(), 89)),
        to: endOfDay(new Date()),
      };
    case 'ytd':
      return resolvePresetToRange('this_year');
    default:
      return undefined;
  }
}

type ReportsShellProps = {
  initialView?: string;
  initialPeriod?: string;
};

export function ReportsShell({
  initialView,
  initialPeriod,
}: ReportsShellProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { permissions } = usePermissions();
  const [search, setSearch] = React.useState('');
  const [refreshKey, setRefreshKey] = React.useState(0);

  const view = (searchParams.get('view') ??
    initialView ??
    DEFAULT_REPORT_VIEW) as ReportViewId;
  const fromParam = searchParams.get('from') ?? undefined;
  const toParam = searchParams.get('to') ?? undefined;
  const periodParam = searchParams.get('period') ?? initialPeriod;
  const range = React.useMemo(
    () =>
      rangeFromISO(fromParam, toParam) ??
      legacyPeriodRange(periodParam) ??
      resolvePresetToRange('last_30')!,
    [fromParam, toParam, periodParam],
  );
  const iso = toISODateRange(range)!;
  const rangeKey = reportRangeKey(iso.from, iso.to);
  const rangeLabel = formatDateRangeLabel(range);
  const activeView = getReportView(view) ?? getReportView(DEFAULT_REPORT_VIEW)!;

  const visibleViews = REPORT_VIEWS.filter((v) => {
    if (v.permission && !hasPermission(permissions, v.permission)) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      v.label.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q)
    );
  });

  function navigate(nextView: string, nextRange?: DateRange) {
    const nextIso = toISODateRange(nextRange) ?? iso;
    const params = new URLSearchParams();
    params.set('view', nextView);
    params.set('from', nextIso.from);
    params.set('to', nextIso.to);
    router.replace(`/dashboard/reports?${params.toString()}`, {
      scroll: false,
    });
  }

  async function handleExport(format: TableExportFormat, brand: ReportBrand) {
    const filename = `report-${view}-${iso.from}_${iso.to}`;
    const dl = (headers: string[], rows: Parameters<typeof downloadTable>[2]) =>
      downloadTable(filename, headers, rows, format, {
        ...brand,
        title: `Report · ${view}`,
        subtitle: rangeLabel,
      });
    if (view === 'summary') {
      const data = await reportsApi.getSummary(rangeKey);
      dl(
        ['KPI', 'Value', 'Change'],
        data.kpis.map((k) => [k.label, k.value, k.change ?? '']),
      );
      return;
    }
    if (view === 'sales') {
      const data = await reportsApi.getSales(rangeKey);
      dl(
        ['KPI', 'Value'],
        data.kpis.map((k) => [k.label, k.value]),
      );
      return;
    }
    if (view === 'revenue') {
      const data = await reportsApi.getRevenue(rangeKey);
      dl(
        ['KPI', 'Value'],
        [
          ...data.kpis.map((k) => [k.label, k.value]),
          ...data.breakdown.map((b) => [`Category: ${b.label}`, b.value]),
        ],
      );
      return;
    }
    if (view === 'product-daily') {
      const data = await reportsApi.getProductDaily(rangeKey);
      dl(
        ['Day', 'Units'],
        data.map((d) => [d.label, d.value]),
      );
      return;
    }
    if (view === 'team-targets') {
      const rows = await reportsApi.getTeamTargets(rangeKey);
      dl(
        [
          'Name',
          'Target orders',
          'Actual orders',
          'Target revenue',
          'Actual revenue',
          'Progress %',
        ],
        rows.map((r) => [
          r.name,
          r.targetOrders,
          r.actualOrders,
          r.targetRevenueBdt,
          r.actualRevenueBdt,
          r.progressPercent,
        ]),
      );
      return;
    }
    if (view === 'upsales') {
      const rows = await reportsApi.getUpsales(rangeKey);
      dl(
        ['Base', 'Upsell', 'Count', 'Revenue', 'Rate'],
        rows.map((r) => [
          r.baseProduct,
          r.upsellProduct,
          r.count,
          r.revenueBdt,
          r.rate,
        ]),
      );
      return;
    }
    if (view === 'platform') {
      const data = await reportsApi.getPlatform();
      dl(
        ['KPI', 'Value'],
        data.kpis.map((k) => [k.label, k.value]),
      );
      return;
    }
    if (view === 'repeat-customers') {
      const rows = await reportsApi.getRepeatCustomers(rangeKey);
      dl(
        ['Name', 'Mobile', 'Orders', 'Spent', 'Last order'],
        rows.map((r) => [
          r.name,
          r.mobile,
          r.orderCount,
          r.totalSpentBdt,
          r.lastOrderDate,
        ]),
      );
      return;
    }
    if (
      view === 'agents' ||
      view === 'orders-by-employee' ||
      view === 'employee-activity' ||
      view === 'teams'
    ) {
      const rows = await reportsApi.getEmployees(view, rangeKey);
      dl(
        ['Name', 'Role', 'Orders', 'Revenue'],
        rows.map((r) => [r.name, r.role, r.orders, r.revenueBdt]),
      );
      return;
    }
    if (view === 'sources') {
      const rows = await reportsApi.getLeadSources(rangeKey);
      dl(
        ['Source', 'Leads', 'Orders', 'Conversion', 'Revenue'],
        rows.map((r) => [
          r.source,
          r.leads,
          r.orders,
          r.conversionRate,
          r.revenueBdt,
        ]),
      );
      return;
    }
    if (view === 'login-history') {
      const rows = await reportsApi.getLoginHistory();
      dl(
        ['User', 'Email', 'IP', 'Device', 'Time', 'Status'],
        rows.map((r) => [
          r.userName,
          r.email,
          r.ip,
          r.device,
          r.loggedInAt,
          r.status,
        ]),
      );
      return;
    }
    if (view === 'marketing' || view === 'campaign') {
      const data = await reportsApi.getMarketing(rangeKey);
      dl(
        ['Campaign', 'Spend', 'Revenue', 'ROAS', 'Orders'],
        data.campaigns.map((c) => [
          c.name,
          c.spendBdt,
          c.revenueBdt,
          c.roas,
          c.orders,
        ]),
      );
      return;
    }
    const ranked = await reportsApi.getRankedProducts(view, rangeKey);
    dl(
      ['Rank', 'Product', 'SKU', 'Value', 'Secondary'],
      ranked.map((r) => [
        r.rank,
        r.name,
        r.sku ?? '',
        r.value,
        r.secondaryValue ?? '',
      ]),
    );
  }

  return (
    <PageShell
      title="Reports & Analytics"
      description="Sales, products, team performance, marketing ROI, and security insights."
    >
      <div className={ORDER_PAGE_GAP}>
        <CrmPageActions moduleId="reports" />

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <DateRangePicker
            align="start"
            value={range}
            onChange={(next) => {
              if (next?.from)
                navigate(view, { from: next.from, to: next.to ?? next.from });
            }}
            allowAllTime={false}
            placeholder="Last 30 days"
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRefreshKey((k) => k + 1)}
            >
              <RefreshCw className="size-4" />
              Refresh
            </Button>
            <Can permission="reports.export">
              <ExportMenu
                filename={`report-${view}-${iso.from}_${iso.to}`}
                headers={[]}
                rows={[[]]}
                title={`Report · ${view}`}
                subtitle={rangeLabel}
                onExport={(format, brand) => void handleExport(format, brand)}
              />
            </Can>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm"
                placeholder="Search reports…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <nav className="space-y-4 rounded-lg border bg-card p-2">
              {REPORT_CATEGORIES.map((cat) => {
                const items = visibleViews.filter((v) => v.category === cat.id);
                if (!items.length) return null;
                return (
                  <div key={cat.id}>
                    <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {cat.label}
                    </p>
                    <ul className="space-y-0.5">
                      {items.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => navigate(item.id)}
                            className={cn(
                              'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                              view === item.id
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                            )}
                          >
                            <item.icon className="size-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </nav>
          </aside>

          <main className="min-w-0 space-y-4">
            <div className="rounded-lg border bg-muted/30 px-4 py-3">
              <h2 className="text-base font-semibold">{activeView.label}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {activeView.description}
              </p>
            </div>
            <ReportContent
              key={`${view}-${rangeKey}-${refreshKey}`}
              view={view}
              period={rangeKey}
            />
          </main>
        </div>
      </div>
    </PageShell>
  );
}
