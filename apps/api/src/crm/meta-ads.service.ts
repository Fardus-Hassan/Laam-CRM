import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import type {
  MetaAdsDashboard,
  MetaAdsLevel,
  MetaAdsRealSales,
  MetaAdsList,
  MetaAdsSettings,
  MetaAdsSummary,
  MetaAdsSyncRequest,
  MetaAdsSyncResult,
  MetaAdsTestResult,
  UpdateMetaAdsSettings,
} from '@laam/types';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import {
  addressFieldMatches,
  listDistrictOptions,
  needlesForDistrict,
} from './address-location';
import { decryptSecret, encryptSecret } from './credentials-crypto.util';
import { MetaCapiService } from './meta-capi.service';
import {
  META_SYNC_DAYS,
  META_SYNC_MAX_DAYS,
  addDaysYmd,
  assertNotMaskedSecret,
  buildRealSalesRows,
  changePercent,
  graphUrl,
  metaActionValue,
  metaErrorMessage,
  rate,
  safeGraphNext,
  uniqueAdAccountIds,
  ymdInDhaka,
} from './meta-ads.util';

const LEVELS: MetaAdsLevel[] = ['campaign', 'adset', 'ad'];
const FETCH_TIMEOUT_MS = 180_000;
const MAX_PAGES = 25;

type StoredSettings = {
  id: string;
  enabled: boolean;
  adAccountIds: string[];
  accessTokenEnc: string | null;
  pixelId: string | null;
  capiTokenEnc: string | null;
  saleBasis: string;
  accountNames: Prisma.JsonValue;
  lastTestedAt: Date | null;
  lastSyncAt: Date | null;
  lastError: string | null;
  usdToBdt: Prisma.Decimal | null;
};

@Injectable()
export class MetaAdsService {
  private readonly logger = new Logger(MetaAdsService.name);
  private readonly syncing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly capi?: MetaCapiService,
  ) {}

  async getSettings(organizationId: string): Promise<MetaAdsSettings> {
    const row = await this.prisma.metaAdsSettings.findUnique({
      where: { organizationId },
    });
    return this.toSettings(row);
  }

  async saveSettings(
    organizationId: string,
    payload: UpdateMetaAdsSettings,
  ): Promise<MetaAdsSettings> {
    assertNotMaskedSecret(payload.accessToken, 'Access token');
    assertNotMaskedSecret(payload.capiToken, 'Conversions API token');
    const adAccountIds = uniqueAdAccountIds(payload.adAccountIds);
    const pixelId = payload.pixelId?.trim() || null;
    if (pixelId && !/^\d{5,32}$/.test(pixelId)) {
      throw new BadRequestException('Pixel ID must be numeric');
    }
    const existing = await this.prisma.metaAdsSettings.findUnique({
      where: { organizationId },
    });
    const accessTokenEnc = payload.accessToken?.trim()
      ? encryptSecret(payload.accessToken.trim())
      : existing?.accessTokenEnc ?? null;
    const capiTokenEnc = payload.capiToken?.trim()
      ? encryptSecret(payload.capiToken.trim())
      : existing?.capiTokenEnc ?? null;
    if (payload.enabled && (!accessTokenEnc || adAccountIds.length === 0)) {
      throw new BadRequestException(
        'Add an Ad Account ID and a System User token before turning Meta on.',
      );
    }
    const accountsChanged =
      existing &&
      existing.adAccountIds.slice().sort().join() !== adAccountIds.slice().sort().join();
    const tokenChanged = Boolean(payload.accessToken?.trim());
    const row = await this.prisma.metaAdsSettings.upsert({
      where: { organizationId },
      create: {
        organizationId,
        enabled: payload.enabled,
        adAccountIds,
        accessTokenEnc,
        pixelId,
        capiTokenEnc,
        saleBasis: payload.saleBasis,
      },
      update: {
        enabled: payload.enabled,
        adAccountIds,
        accessTokenEnc,
        pixelId,
        capiTokenEnc,
        saleBasis: payload.saleBasis,
        ...(accountsChanged || tokenChanged
          ? { lastError: null, lastTestedAt: null }
          : {}),
      },
    });
    return this.toSettings(row);
  }

  async testConnection(organizationId: string): Promise<MetaAdsTestResult> {
    const row = await this.prisma.metaAdsSettings.findUnique({ where: { organizationId } });
    const hasAds = Boolean(row?.accessTokenEnc && row.adAccountIds.length);
    const hasCapi = Boolean(row?.pixelId && row.capiTokenEnc);
    if (!row || (!hasAds && !hasCapi)) {
      throw new BadRequestException(
        'Meta is not set up. Add an Ad Account ID and token, or a Pixel ID and Conversions API token.',
      );
    }
    const token = hasAds ? this.token(row) : '';
    const accounts: MetaAdsTestResult['accounts'] = [];
    if (!hasAds) {
      // Pixel-only check below.
    } else for (const id of row.adAccountIds) {
      const url = graphUrl(`act_${id}`);
      url.searchParams.set('fields', 'name,account_status,currency');
      url.searchParams.set('access_token', token);
      try {
        const body = await this.getJson(url);
        if (body && typeof body === 'object' && 'error' in body) {
          accounts.push({
            id,
            name: id,
            currency: null,
            error: metaErrorMessage(body, 'Meta rejected this ad account'),
          });
          continue;
        }
        const record = body as { name?: string; currency?: string };
        accounts.push({
          id,
          name: record.name?.trim() || id,
          currency: record.currency ?? null,
        });
      } catch (error) {
        accounts.push({
          id,
          name: id,
          currency: null,
          error: error instanceof Error ? error.message : 'Could not reach Meta',
        });
      }
    }
    const failed = accounts.filter((account) => account.error);
    const pixel =
      hasCapi && this.capi
        ? await this.capi.testPixel(row.pixelId!, row.capiTokenEnc!).catch((error) => ({
            ok: false as const,
            name: null,
            error: error instanceof Error ? error.message : 'Could not reach Meta',
          }))
        : undefined;
    const names = Object.fromEntries(
      accounts.filter((account) => !account.error).map((account) => [account.id, account.name]),
    );
    const problems = [
      ...failed.map((account) => `${account.id}: ${account.error}`),
      ...(pixel && !pixel.ok ? [`Pixel: ${pixel.error}`] : []),
    ];
    await this.prisma.metaAdsSettings.update({
      where: { organizationId },
      data: {
        lastTestedAt: new Date(),
        ...(hasAds ? { accountNames: names } : {}),
        lastError: problems.length ? problems.join(' · ').slice(0, 500) : null,
      },
    });
    return { ok: problems.length === 0, accounts, pixel };
  }

  async sync(organizationId: string, request: MetaAdsSyncRequest = {}): Promise<MetaAdsSyncResult> {
    if (this.syncing.has(organizationId)) {
      throw new BadRequestException('A Meta sync is already running. Try again in a minute.');
    }
    this.syncing.add(organizationId);
    try {
      const row = await this.requireReady(organizationId, true);
      const token = this.token(row);
      const range = this.syncRange(request.from, request.to);
      const accountIds = this.syncAccountIds(row.adAccountIds, request.adAccountIds);
      const depth = request.depth ?? 'full';
      const statuses = request.statuses?.length ? [...new Set(request.statuses)] : [];
      let rows = 0;
      const names = { ...((row.accountNames ?? {}) as Record<string, string>) };
      const failed: string[] = [];
      for (const adAccountId of accountIds) {
        try {
          const saved = await this.syncAdAccount(
            organizationId,
            adAccountId,
            token,
            range.from,
            range.to,
            depth,
            statuses,
          );
          names[adAccountId] = saved.name;
          rows += saved.rows;
        } catch (error) {
          const message = error instanceof BadRequestException ? error.message : 'Meta request failed';
          failed.push(`${adAccountId}: ${message}`);
        }
      }
      if (failed.length === accountIds.length) {
        await this.markError(organizationId, failed.join(' | '));
        throw new BadRequestException(failed[0] ?? 'Meta request failed');
      }
      const syncedAt = new Date();
      await this.prisma.metaAdsSettings.update({
        where: { organizationId },
        data: {
          lastSyncAt: syncedAt,
          lastError: failed.length ? failed.join(' | ').slice(0, 500) : null,
          accountNames: names,
          lastTestedAt: syncedAt,
        },
      });
      return {
        syncedAt: syncedAt.toISOString(),
        accounts: accountIds.length - failed.length,
        rows,
        failed,
      };
    } finally {
      this.syncing.delete(organizationId);
    }
  }

  async dashboard(
    organizationId: string,
    query: {
      from: string;
      to: string;
      compareFrom: string;
      compareTo: string;
      adAccountIds?: string[];
      status?: string;
      locations?: string[];
      genders?: string[];
      ages?: string[];
      objectives?: string[];
      cprOp?: 'gte' | 'eq' | 'lte';
      cpr?: number;
    },
  ): Promise<MetaAdsDashboard> {
    this.assertRange(query.from, query.to);
    this.assertRange(query.compareFrom, query.compareTo);
    const settings = await this.prisma.metaAdsSettings.findUnique({
      where: { organizationId },
    });
    const names = (settings?.accountNames ?? {}) as Record<string, string>;
    const locations = query.locations?.map((item) => item.trim()).filter(Boolean) ?? [];
    const genders = query.genders?.map((item) => item.trim().toLowerCase()).filter(Boolean) ?? [];
    const ages = query.ages?.map((item) => item.trim()).filter(Boolean) ?? [];
    const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
    const accountIds = query.adAccountIds?.filter(Boolean) ?? [];
    const audience = { genders, ages, objectives };
    const [current, compare, locationRows, objectiveOptions, audienceReady] = await Promise.all([
      this.campaignTotals(organizationId, query.from, query.to, accountIds, locations, audience),
      this.campaignTotals(organizationId, query.compareFrom, query.compareTo, accountIds, locations, audience),
      this.prisma.metaAdsInsight.findMany({
        where: { organizationId, level: 'campaign', gender: '', age: '', NOT: { location: '' } },
        distinct: ['location'],
        select: { location: true },
        orderBy: { location: 'asc' },
        take: 200,
      }),
      this.listObjectives(organizationId),
      this.prisma.metaAdsInsight.findFirst({
        where: { organizationId, gender: { not: '' } },
        select: { id: true },
      }),
    ]);
    const status = query.status?.trim().toUpperCase();
    const items = [...current.values()]
      .map((row) => {
        const previous = compare.get(row.campaignId) ?? emptyMetrics();
        const metrics = metricsOf(row);
        const compareMetrics = metricsOf(previous);
        return {
          adAccountId: row.adAccountId,
          accountName: names[row.adAccountId] ?? null,
          campaignId: row.campaignId,
          campaignName: row.campaignName,
          status: row.status,
          dailyBudget: row.dailyBudget,
          ...metrics,
          compare: compareMetrics,
          change: {
            purchases: changePercent(metrics.purchases, compareMetrics.purchases),
            costPerPurchase: changePercent(metrics.costPerPurchase, compareMetrics.costPerPurchase),
            spend: changePercent(metrics.spend, compareMetrics.spend),
            purchaseValue: changePercent(metrics.purchaseValue, compareMetrics.purchaseValue),
            roas: changePercent(metrics.roas, compareMetrics.roas),
            ctr: changePercent(metrics.ctr, compareMetrics.ctr),
            cpm: changePercent(metrics.cpm, compareMetrics.cpm),
          },
        };
      })
      .filter((row) => !status || (row.status ?? '').toUpperCase() === status)
      .filter((row) => matchesCpr(row.costPerPurchase, query.cprOp, query.cpr));
    return {
      from: query.from,
      to: query.to,
      compareFrom: query.compareFrom,
      compareTo: query.compareTo,
      connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.adAccountIds.length),
      lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
      lastError: settings?.lastError ?? null,
      syncDays: META_SYNC_DAYS,
      accounts: (settings?.adAccountIds ?? []).map((id) => ({ id, name: names[id] || id })),
      locations: locationRows.map((row) => row.location),
      objectives: objectiveOptions,
      audienceReady: Boolean(audienceReady),
      items,
    };
  }

  async realSales(
    organizationId: string,
    query: {
      from: string;
      to: string;
      compareFrom: string;
      compareTo: string;
      adAccountIds?: string[];
      status?: string;
      districts?: string[];
      objectives?: string[];
      cprOp?: 'gte' | 'eq' | 'lte';
      cpr?: number;
    },
  ): Promise<MetaAdsRealSales> {
    this.assertRange(query.from, query.to);
    this.assertRange(query.compareFrom, query.compareTo);
    const settings = await this.prisma.metaAdsSettings.findUnique({ where: { organizationId } });
    const names = (settings?.accountNames ?? {}) as Record<string, string>;
    const accountIds = query.adAccountIds?.filter(Boolean) ?? [];
    const districts = query.districts?.map((item) => item.trim()).filter(Boolean) ?? [];
    const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
    const [current, compare, orders, previousOrders, objectiveOptions] = await Promise.all([
      this.campaignTotals(organizationId, query.from, query.to, accountIds, [], { objectives }),
      this.campaignTotals(organizationId, query.compareFrom, query.compareTo, accountIds, [], { objectives }),
      this.loadRealSalesOrders(organizationId, query.from, query.to, districts),
      this.loadRealSalesOrders(organizationId, query.compareFrom, query.compareTo, districts),
      this.listObjectives(organizationId),
    ]);
    const currentRows = buildRealSalesRows(orders, [...current.values()]).filter(
      (row) => !objectives.length || current.has(row.campaignId),
    );
    const compareRows = new Map(
      buildRealSalesRows(previousOrders, [...compare.values()]).map((row) => [row.campaignId, row]),
    );
    const status = query.status?.trim().toUpperCase();
    const items = currentRows
      .map((row) => {
        const previous = compareRows.get(row.campaignId);
        const metrics = this.realSalesMetrics(row);
        const compareMetrics = previous
          ? this.realSalesMetrics(previous)
          : {
              orders: 0,
              metaOrders: 0,
              courierSubmitted: 0,
              courierSubmittedAmount: 0,
              spend: 0,
              costPerPurchase: 0,
              roas: 0,
              conversion: 0,
            };
        return {
          adAccountId: row.adAccountId,
          accountName: names[row.adAccountId] ?? null,
          campaignId: row.campaignId,
          campaignName: row.campaignName,
          status: row.status,
          dailyBudget: row.dailyBudget,
          matched: row.matched,
          statuses: row.statuses,
          ...metrics,
          compare: compareMetrics,
          change: {
            orders: changePercent(metrics.orders, compareMetrics.orders),
            metaOrders: changePercent(metrics.metaOrders, compareMetrics.metaOrders),
            courierSubmitted: changePercent(metrics.courierSubmitted, compareMetrics.courierSubmitted),
            courierSubmittedAmount: changePercent(
              metrics.courierSubmittedAmount,
              compareMetrics.courierSubmittedAmount,
            ),
            spend: changePercent(metrics.spend, compareMetrics.spend),
            costPerPurchase: changePercent(metrics.costPerPurchase, compareMetrics.costPerPurchase),
            roas: changePercent(metrics.roas, compareMetrics.roas),
            conversion: changePercent(metrics.conversion, compareMetrics.conversion),
          },
        };
      })
      .filter((row) => row.orders > 0 || row.metaOrders > 0 || row.spend > 0)
      .filter((row) => !accountIds.length || accountIds.includes(row.adAccountId))
      .filter((row) => !status || (row.status ?? '').toUpperCase() === status)
      .filter((row) => matchesCpr(row.costPerPurchase, query.cprOp, query.cpr))
      .sort((a, b) => b.spend - a.spend || b.orders - a.orders)
      .slice(0, 500);
    return {
      from: query.from,
      to: query.to,
      compareFrom: query.compareFrom,
      compareTo: query.compareTo,
      connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.adAccountIds.length),
      lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
      lastError: settings?.lastError ?? null,
      accounts: (settings?.adAccountIds ?? []).map((id) => ({ id, name: names[id] || id })),
      districts: listDistrictOptions().map((option) => option.value),
      objectives: objectiveOptions,
      items,
    };
  }

  async summary(
    organizationId: string,
    from: string,
    to: string,
    objectives: string[] = [],
  ): Promise<MetaAdsSummary> {
    this.assertRange(from, to);
    const settings = await this.prisma.metaAdsSettings.findUnique({
      where: { organizationId },
    });
    const objectiveList = objectives.map((item) => item.trim()).filter(Boolean);
    const [totals, objectiveOptions, locationRows, audienceReady] = await Promise.all([
      this.prisma.metaAdsInsight.aggregate({
      where: {
        organizationId,
        level: 'campaign',
        location: '',
        gender: '',
        age: '',
        date: { gte: from, lte: to },
        ...(objectiveList.length ? { objective: { in: objectiveList } } : {}),
      },
      _sum: {
        spend: true,
        impressions: true,
        clicks: true,
        reach: true,
        purchases: true,
        purchaseValue: true,
      },
    }),
      this.listObjectives(organizationId),
      this.prisma.metaAdsInsight.findMany({
        where: { organizationId, level: 'campaign', gender: '', age: '', NOT: { location: '' } },
        distinct: ['location'],
        select: { location: true },
        orderBy: { location: 'asc' },
        take: 200,
      }),
      this.prisma.metaAdsInsight.findFirst({
        where: { organizationId, gender: { not: '' } },
        select: { id: true },
      }),
    ]);
    const spend = num(totals._sum.spend);
    const impressions = totals._sum.impressions ?? 0;
    const clicks = totals._sum.clicks ?? 0;
    return {
      from,
      to,
      spend,
      impressions,
      clicks,
      reach: totals._sum.reach ?? 0,
      purchases: totals._sum.purchases ?? 0,
      purchaseValue: num(totals._sum.purchaseValue),
      ctr: rate(clicks, impressions, 100),
      cpc: rate(spend, clicks),
      cpm: rate(spend, impressions, 1000),
      connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.adAccountIds.length),
      lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
      lastError: settings?.lastError ?? null,
      syncDays: META_SYNC_DAYS,
      accounts: (settings?.adAccountIds ?? []).map((id) => ({
        id,
        name: ((settings?.accountNames ?? {}) as Record<string, string>)[id] || id,
      })),
      objectives: objectiveOptions,
      locations: locationRows.map((row) => row.location),
      audienceReady: Boolean(audienceReady),
    };
  }

  async list(
    organizationId: string,
    query: {
      level: MetaAdsLevel;
      from: string;
      to: string;
      compareFrom?: string;
      compareTo?: string;
      q?: string;
      status?: string;
      adAccountId?: string;
      adAccountIds?: string[];
      locations?: string[];
      genders?: string[];
      ages?: string[];
      objectives?: string[];
      cprOp?: 'gte' | 'eq' | 'lte';
      cpr?: number;
      page?: number;
      pageSize?: number;
      sort?: string;
      order?: 'asc' | 'desc';
    },
  ): Promise<MetaAdsList> {
    this.assertRange(query.from, query.to);
    if (query.compareFrom && query.compareTo) this.assertRange(query.compareFrom, query.compareTo);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(1000, Math.max(1, query.pageSize ?? 25));
    const objectiveList = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
    const genders = query.genders?.map((item) => item.trim().toLowerCase()).filter(Boolean) ?? [];
    const ages = query.ages?.map((item) => item.trim()).filter(Boolean) ?? [];
    const locations = query.locations?.map((item) => item.trim()).filter(Boolean) ?? [];
    const accountIds = [
      ...(query.adAccountIds ?? []),
      ...(query.adAccountId ? [query.adAccountId] : []),
    ].filter(Boolean);
    const demographic = genders.length > 0 || ages.length > 0;
    const slice = demographic
      ? {
          location: '',
          gender: genders.length ? { in: genders } : { not: '' },
          age: ages.length ? { in: ages } : { not: '' },
        }
      : {
          gender: '',
          age: '',
          ...(locations.length ? { location: { in: locations } } : { location: '' }),
        };
    const emptyTotals = { count: 0, spend: 0, impressions: 0, clicks: 0, purchases: 0, purchaseValue: 0 };
    let campaignIds: string[] | undefined;
    if (query.level !== 'campaign' && (demographic || locations.length > 0)) {
      const matched = await this.prisma.metaAdsInsight.groupBy({
        by: ['objectId'],
        where: {
          organizationId,
          level: 'campaign',
          date: { gte: query.from, lte: query.to },
          ...(accountIds.length ? { adAccountId: { in: accountIds } } : {}),
          ...(objectiveList.length ? { objective: { in: objectiveList } } : {}),
          ...slice,
        },
      });
      campaignIds = matched.map((row) => row.objectId);
      if (!campaignIds.length) {
        return {
          from: query.from,
          to: query.to,
          level: query.level,
          total: 0,
          page,
          pageSize,
          totals: emptyTotals,
          items: [],
        };
      }
    }
    const where = {
      organizationId,
      level: query.level,
      date: { gte: query.from, lte: query.to },
      ...(accountIds.length ? { adAccountId: { in: accountIds } } : {}),
      ...(objectiveList.length ? { objective: { in: objectiveList } } : {}),
      ...(query.level === 'campaign'
        ? slice
        : {
            gender: '',
            age: '',
            location: '',
            ...(campaignIds ? { campaignId: { in: campaignIds } } : {}),
          }),
    };
    const grouped = await this.prisma.metaAdsInsight.groupBy({
      by: ['objectId'],
      where,
      _sum: {
        spend: true,
        impressions: true,
        clicks: true,
        reach: true,
        purchases: true,
        purchaseValue: true,
      },
    });
    const compareGrouped =
      query.compareFrom && query.compareTo
        ? await this.prisma.metaAdsInsight.groupBy({
            by: ['objectId'],
            where: { ...where, date: { gte: query.compareFrom, lte: query.compareTo } },
            _sum: {
              spend: true,
              impressions: true,
              clicks: true,
              purchases: true,
              purchaseValue: true,
            },
          })
        : [];
    const compareById = new Map(compareGrouped.map((row) => [row.objectId, row]));
    const ids = grouped.map((row) => row.objectId);
    const latest = ids.length
      ? await this.prisma.metaAdsInsight.findMany({
          where: { organizationId, level: query.level, objectId: { in: ids }, location: '', gender: '', age: '' },
          orderBy: { date: 'desc' },
          distinct: ['objectId'],
          select: {
            objectId: true,
            objectName: true,
            adAccountId: true,
            campaignId: true,
            campaignName: true,
            adsetId: true,
            adsetName: true,
            status: true,
            dailyBudget: true,
          },
        })
      : [];
    const byId = new Map(latest.map((row) => [row.objectId, row]));
    const settings = await this.prisma.metaAdsSettings.findUnique({
      where: { organizationId },
      select: { accountNames: true },
    });
    const names = (settings?.accountNames ?? {}) as Record<string, string>;
    const needle = query.q?.trim().toLowerCase();
    const status = query.status?.trim().toUpperCase();
    const rows = grouped
      .map((row) => {
        const meta = byId.get(row.objectId);
        const spend = num(row._sum.spend);
        const impressions = row._sum.impressions ?? 0;
        const clicks = row._sum.clicks ?? 0;
        const purchases = row._sum.purchases ?? 0;
        const purchaseValue = num(row._sum.purchaseValue);
        const metrics = listMetrics(spend, impressions, clicks, purchases, purchaseValue);
        const previous = compareById.get(row.objectId);
        const compare = listMetrics(
          num(previous?._sum.spend),
          previous?._sum.impressions ?? 0,
          previous?._sum.clicks ?? 0,
          previous?._sum.purchases ?? 0,
          num(previous?._sum.purchaseValue),
        );
        return {
          objectId: row.objectId,
          objectName: meta?.objectName ?? row.objectId,
          adAccountId: meta?.adAccountId ?? '',
          accountName: meta ? names[meta.adAccountId] ?? null : null,
          campaignId: meta?.campaignId ?? null,
          campaignName: meta?.campaignName ?? null,
          adsetId: meta?.adsetId ?? null,
          adsetName: meta?.adsetName ?? null,
          status: meta?.status ?? null,
          dailyBudget:
            query.level === 'ad' || meta?.dailyBudget == null || Number(meta.dailyBudget) <= 0
              ? null
              : Number(meta.dailyBudget),
          impressions,
          clicks,
          reach: row._sum.reach ?? 0,
          cpc: rate(spend, clicks),
          ...metrics,
          compare,
          change: {
            purchases: changePercent(metrics.purchases, compare.purchases),
            costPerPurchase: changePercent(metrics.costPerPurchase, compare.costPerPurchase),
            spend: changePercent(metrics.spend, compare.spend),
            purchaseValue: changePercent(metrics.purchaseValue, compare.purchaseValue),
            roas: changePercent(metrics.roas, compare.roas),
            ctr: changePercent(metrics.ctr, compare.ctr),
            cpm: changePercent(metrics.cpm, compare.cpm),
          },
        };
      })
      .filter((row) => {
        if (status && (row.status ?? '').toUpperCase() !== status) return false;
        if (!matchesCpr(rate(row.spend, row.purchases), query.cprOp, query.cpr)) return false;
        if (!needle) return true;
        return [row.objectName, row.campaignName, row.adsetName, row.objectId]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(needle));
      });
    if (query.level === 'campaign') {
      const missing = rows.filter((row) => row.dailyBudget == null).map((row) => row.objectId);
      const sums = await this.adsetDailyBudgetSums(organizationId, missing);
      for (const row of rows) {
        if (row.dailyBudget == null) row.dailyBudget = sums.get(row.objectId) ?? null;
      }
    }
    const sortBy = LIST_SORT_KEYS.has(query.sort ?? '') ? query.sort! : 'spend';
    const sortDesc = query.order !== 'asc';
    rows.sort(
      (a, b) => compareListRows(a, b, sortBy, sortDesc) || a.objectId.localeCompare(b.objectId),
    );
    const totals = rows.reduce(
      (sum, row) => ({
        count: sum.count + 1,
        spend: sum.spend + row.spend,
        impressions: sum.impressions + row.impressions,
        clicks: sum.clicks + row.clicks,
        purchases: sum.purchases + row.purchases,
        purchaseValue: sum.purchaseValue + row.purchaseValue,
      }),
      { count: 0, spend: 0, impressions: 0, clicks: 0, purchases: 0, purchaseValue: 0 },
    );
    return {
      from: query.from,
      to: query.to,
      level: query.level,
      total: rows.length,
      page,
      pageSize,
      totals,
      items: rows.slice((page - 1) * pageSize, page * pageSize),
    };
  }

  /** Background tick. Skips orgs that are not turned on. */
  async syncEnabledOrganizations(): Promise<void> {
    const due = await this.prisma.metaAdsSettings.findMany({
      where: {
        enabled: true,
        accessTokenEnc: { not: null },
        OR: [
          { lastSyncAt: null },
          { lastSyncAt: { lt: new Date(Date.now() - 3 * 60 * 60 * 1000) } },
        ],
      },
      select: { organizationId: true },
      take: 20,
    });
    for (const row of due) {
      try {
        await this.sync(row.organizationId);
      } catch (error) {
        this.logger.warn(
          `Meta sync ${row.organizationId} skipped: ${error instanceof Error ? error.message : error}`,
        );
      }
    }
  }

  private async requireReady(organizationId: string, mustBeEnabled: boolean): Promise<StoredSettings> {
    const row = await this.prisma.metaAdsSettings.findUnique({ where: { organizationId } });
    if (!row?.accessTokenEnc || row.adAccountIds.length === 0) {
      throw new BadRequestException(
        'Meta is not set up. Add an Ad Account ID and token in Settings → Integrations → Meta.',
      );
    }
    if (mustBeEnabled && !row.enabled) {
      throw new BadRequestException('Turn Meta on in Settings before syncing.');
    }
    return row;
  }

  private token(row: StoredSettings): string {
    try {
      const token = decryptSecret(row.accessTokenEnc!).trim();
      if (!token) throw new Error('empty');
      return token;
    } catch {
      throw new BadRequestException('Saved Meta token could not be read. Paste it again and save.');
    }
  }

  private toSettings(row: StoredSettings | null): MetaAdsSettings {
    const names = (row?.accountNames ?? {}) as Record<string, string>;
    return {
      enabled: row?.enabled ?? false,
      adAccountIds: row?.adAccountIds ?? [],
      accountNames: names,
      hasAccessToken: Boolean(row?.accessTokenEnc),
      pixelId: row?.pixelId ?? null,
      hasCapiToken: Boolean(row?.capiTokenEnc),
      saleBasis: row?.saleBasis === 'confirm' ? 'confirm' : 'delivered',
      lastTestedAt: row?.lastTestedAt?.toISOString() ?? null,
      lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
      lastError: row?.lastError ?? null,
      syncDays: META_SYNC_DAYS,
      usdToBdt: row?.usdToBdt == null ? null : Number(row.usdToBdt),
    };
  }

  async getFx(organizationId: string): Promise<{ usdToBdt: number | null }> {
    const row = await this.prisma.metaAdsSettings.findUnique({
      where: { organizationId },
      select: { usdToBdt: true },
    });
    return { usdToBdt: row?.usdToBdt == null ? null : Number(row.usdToBdt) };
  }

  async setFx(organizationId: string, usdToBdt: number | null): Promise<{ usdToBdt: number | null }> {
    const row = await this.prisma.metaAdsSettings.upsert({
      where: { organizationId },
      create: { organizationId, usdToBdt },
      update: { usdToBdt },
      select: { usdToBdt: true },
    });
    return { usdToBdt: row.usdToBdt == null ? null : Number(row.usdToBdt) };
  }

  private assertRange(from: string, to: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
      throw new BadRequestException('Use a valid date range (YYYY-MM-DD).');
    }
    const span = (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000;
    if (span > 366) throw new BadRequestException('Date range cannot be longer than 366 days.');
  }

  private dhakaBounds(from: string, to: string): { gte: Date; lte: Date } {
    return {
      gte: new Date(`${from}T00:00:00+06:00`),
      lte: new Date(`${to}T23:59:59.999+06:00`),
    };
  }

  private loadRealSalesOrders(organizationId: string, from: string, to: string, districts: string[]) {
    return this.prisma.order.findMany({
      where: {
        organizationId,
        deletedAt: null,
        orderDate: this.dhakaBounds(from, to),
        ...(districts.length
          ? {
              OR: [
                { district: { in: districts } },
                ...addressFieldMatches(
                  ['district', 'shippingArea', 'shippingAddress'],
                  districts.flatMap((name) => needlesForDistrict(name)),
                ),
              ],
            }
          : {}),
      },
      select: {
        status: true,
        amount: true,
        utmCampaign: true,
        utmId: true,
        courierConsignmentId: true,
      },
    });
  }

  private realSalesMetrics(row: {
    orders: number;
    metaOrders: number;
    courierSubmitted: number;
    courierSubmittedAmount: number;
    spend: number;
  }) {
    return {
      orders: row.orders,
      metaOrders: row.metaOrders,
      courierSubmitted: row.courierSubmitted,
      courierSubmittedAmount: Math.round(row.courierSubmittedAmount * 100) / 100,
      spend: row.spend,
      costPerPurchase: rate(row.spend, row.courierSubmitted),
      roas: rate(row.courierSubmittedAmount, row.spend),
      conversion: rate(row.courierSubmitted, row.orders, 100),
    };
  }

  private async listObjectives(organizationId: string): Promise<string[]> {
    const rows = await this.prisma.metaAdsInsight.groupBy({
      by: ['objective'],
      where: { organizationId, objective: { not: '' } },
      orderBy: { objective: 'asc' },
      take: 50,
    });
    return rows.map((row) => row.objective);
  }

  private async campaignTotals(
    organizationId: string,
    from: string,
    to: string,
    adAccountIds: string[],
    locations: string[],
    audience: { genders?: string[]; ages?: string[]; objectives?: string[] } = {},
  ): Promise<Map<string, CampaignTotal>> {
    const genders = audience.genders?.filter(Boolean) ?? [];
    const ages = audience.ages?.filter(Boolean) ?? [];
    const objectives = audience.objectives?.filter(Boolean) ?? [];
    const demographic = genders.length > 0 || ages.length > 0;
    const where = {
      organizationId,
      level: 'campaign',
      date: { gte: from, lte: to },
      ...(adAccountIds.length ? { adAccountId: { in: adAccountIds } } : {}),
      ...(objectives.length ? { objective: { in: objectives } } : {}),
      ...(demographic
        ? {
            location: '',
            gender: genders.length ? { in: genders } : { not: '' },
            age: ages.length ? { in: ages } : { not: '' },
          }
        : {
            gender: '',
            age: '',
            ...(locations.length ? { location: { in: locations } } : { location: '' }),
          }),
    };
    const grouped = await this.prisma.metaAdsInsight.groupBy({
      by: ['objectId'],
      where,
      _sum: { spend: true, impressions: true, clicks: true, purchases: true, purchaseValue: true },
    });
    const ids = grouped.map((row) => row.objectId);
    const latest = ids.length
      ? await this.prisma.metaAdsInsight.findMany({
          where: { organizationId, level: 'campaign', objectId: { in: ids }, location: '', gender: '', age: '' },
          orderBy: { date: 'desc' },
          distinct: ['objectId'],
          select: {
            objectId: true,
            objectName: true,
            adAccountId: true,
            status: true,
            dailyBudget: true,
          },
        })
      : [];
    const byId = new Map(latest.map((row) => [row.objectId, row]));
    const out = new Map<string, CampaignTotal>();
    for (const row of grouped) {
      const meta = byId.get(row.objectId);
      out.set(row.objectId, {
        campaignId: row.objectId,
        campaignName: meta?.objectName ?? row.objectId,
        adAccountId: meta?.adAccountId ?? '',
        status: meta?.status ?? null,
        dailyBudget:
          meta?.dailyBudget == null || Number(meta.dailyBudget) <= 0 ? null : Number(meta.dailyBudget),
        spend: num(row._sum.spend),
        impressions: row._sum.impressions ?? 0,
        clicks: row._sum.clicks ?? 0,
        purchases: row._sum.purchases ?? 0,
        purchaseValue: num(row._sum.purchaseValue),
      });
    }
    await this.fillCampaignBudgetsFromAdsets(organizationId, out);
    return out;
  }

  /** Campaign budget when Meta set one. Otherwise the sum of that campaign's ad set daily budgets. */
  private async fillCampaignBudgetsFromAdsets(
    organizationId: string,
    totals: Map<string, CampaignTotal>,
  ): Promise<void> {
    const ids = [...totals.values()].filter((row) => row.dailyBudget == null).map((row) => row.campaignId);
    const sums = await this.adsetDailyBudgetSums(organizationId, ids);
    for (const [campaignId, sum] of sums) {
      const row = totals.get(campaignId);
      if (row && row.dailyBudget == null) row.dailyBudget = sum;
    }
  }

  private async adsetDailyBudgetSums(organizationId: string, campaignIds: string[]): Promise<Map<string, number>> {
    const sums = new Map<string, number>();
    for (let index = 0; index < campaignIds.length; index += 200) {
      const rows = await this.prisma.metaAdsInsight.findMany({
        where: {
          organizationId,
          level: 'adset',
          campaignId: { in: campaignIds.slice(index, index + 200) },
          location: '',
          gender: '',
          age: '',
          dailyBudget: { not: null },
        },
        orderBy: { date: 'desc' },
        distinct: ['objectId'],
        select: { campaignId: true, dailyBudget: true },
      });
      for (const row of rows) {
        if (!row.campaignId || row.dailyBudget == null) continue;
        const amount = Number(row.dailyBudget);
        if (!(amount > 0)) continue;
        sums.set(row.campaignId, Math.round(((sums.get(row.campaignId) ?? 0) + amount) * 100) / 100);
      }
    }
    return sums;
  }

  private syncRange(from: string | undefined, to: string | undefined): { from: string; to: string } {
    const end = to ?? ymdInDhaka();
    const start = from ?? addDaysYmd(end, -(META_SYNC_DAYS - 1));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) {
      throw new BadRequestException('Pick a valid date range.');
    }
    if (end > ymdInDhaka()) {
      throw new BadRequestException('The end date cannot be in the future.');
    }
    const span = Math.round(
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000,
    ) + 1;
    if (span > META_SYNC_MAX_DAYS) {
      throw new BadRequestException(`Sync up to ${META_SYNC_MAX_DAYS} days at a time.`);
    }
    return { from: start, to: end };
  }

  private syncAccountIds(saved: string[], requested: string[] | undefined): string[] {
    if (!requested?.length) return saved;
    const ids = uniqueAdAccountIds(requested);
    const allowed = new Set(saved);
    const unknown = ids.filter((id) => !allowed.has(id));
    if (unknown.length) {
      throw new BadRequestException('That ad account is not connected to this organization.');
    }
    return ids;
  }

  private async syncAdAccount(
    organizationId: string,
    adAccountId: string,
    token: string,
    from: string,
    to: string,
    depth: 'campaign' | 'full',
    statuses: string[],
  ): Promise<{ name: string; rows: number }> {
    const account = await this.fetchAccountName(adAccountId, token);
    if (account.error) {
      throw new BadRequestException(account.error);
    }
    const meta = await this.fetchObjectMeta(adAccountId, token, depth, statuses);
    const levels: MetaAdsLevel[] = depth === 'campaign' ? ['campaign'] : LEVELS;
    let rows = 0;
    for (const level of levels) {
      const insights = await this.fetchInsights(adAccountId, level, from, to, token, statuses);
      rows += await this.upsertInsights(
        organizationId,
        adAccountId,
        level,
        insights,
        meta.status,
        '',
        meta.dailyBudget,
        statuses,
        meta.objectives,
      );
    }
    if (depth === 'full') {
      const byRegion = await this.fetchInsights(
        adAccountId,
        'campaign',
        from,
        to,
        token,
        statuses,
        'region',
      );
      rows += await this.upsertInsights(
        organizationId,
        adAccountId,
        'campaign',
        byRegion,
        meta.status,
        'region',
        meta.dailyBudget,
        statuses,
        meta.objectives,
      );
    }
    const audience = await this.fetchInsights(
      adAccountId,
      'campaign',
      from,
      to,
      token,
      statuses,
      'age,gender',
    );
    rows += await this.replaceAudienceInsights(
      organizationId,
      adAccountId,
      from,
      to,
      audience,
      meta.status.campaign,
      meta.dailyBudget,
      statuses,
      meta.objectives,
    );
    await this.applyObjectives(organizationId, from, to, meta.objectives);
    return { name: account.name, rows };
  }

  private async markError(organizationId: string, message: string): Promise<void> {
    await this.prisma.metaAdsSettings.update({
      where: { organizationId },
      data: { lastError: message.slice(0, 500) },
    });
  }

  private async fetchAccountName(
    adAccountId: string,
    token: string,
  ): Promise<{ name: string; error?: string }> {
    const url = graphUrl(`act_${adAccountId}`);
    url.searchParams.set('fields', 'name');
    url.searchParams.set('access_token', token);
    const body = await this.getJson(url);
    if (body && typeof body === 'object' && 'error' in body) {
      return { name: adAccountId, error: metaErrorMessage(body, 'Meta rejected this ad account') };
    }
    return { name: (body as { name?: string }).name?.trim() || adAccountId };
  }

  private async fetchObjectMeta(
    adAccountId: string,
    token: string,
    depth: 'campaign' | 'full',
    statuses: string[],
  ): Promise<{
    status: Record<MetaAdsLevel, Map<string, string>>;
    dailyBudget: Map<string, number>;
    objectives: Map<string, string>;
  }> {
    const status = {
      campaign: new Map<string, string>(),
      adset: new Map<string, string>(),
      ad: new Map<string, string>(),
    };
    const dailyBudget = new Map<string, number>();
    const objectives = new Map<string, string>();
    const edges: Array<[MetaAdsLevel, string, string]> = [
      ['campaign', 'campaigns', 'id,effective_status,daily_budget,objective'],
      ['adset', 'adsets', 'id,effective_status,daily_budget'],
      ['ad', 'ads', 'id,effective_status'],
    ];
    for (const [level, edge, fields] of edges) {
      if (depth === 'campaign' && level !== 'campaign') continue;
      const url = graphUrl(`act_${adAccountId}/${edge}`);
      url.searchParams.set('fields', fields);
      url.searchParams.set('limit', '200');
      url.searchParams.set('access_token', token);
      const levelStatuses = graphStatuses(statuses, level);
      if (levelStatuses.length) {
        url.searchParams.set(
          'filtering',
          JSON.stringify([{ field: 'effective_status', operator: 'IN', value: levelStatuses }]),
        );
      }
      const rows = await this.collectPages(url);
      for (const row of rows) {
        const id = String((row as { id?: unknown }).id ?? '');
        const value = String((row as { effective_status?: unknown }).effective_status ?? '');
        if (id && value) status[level].set(id, value);
        const budget = Number((row as { daily_budget?: unknown }).daily_budget);
        if (id && Number.isFinite(budget) && budget > 0) dailyBudget.set(id, budget / 100);
        const objective = String((row as { objective?: unknown }).objective ?? '').trim();
        if (level === 'campaign' && id && objective) objectives.set(id, objective.slice(0, 80));
      }
    }
    return { status, dailyBudget, objectives };
  }

  private async fetchInsights(
    adAccountId: string,
    level: MetaAdsLevel,
    from: string,
    to: string,
    token: string,
    statuses: string[] = [],
    breakdown?: 'region' | 'age,gender',
  ): Promise<Array<Record<string, unknown>>> {
    const fields =
      level === 'campaign'
        ? 'campaign_id,campaign_name,spend,impressions,clicks,reach,actions,action_values'
        : level === 'adset'
          ? 'campaign_id,campaign_name,adset_id,adset_name,spend,impressions,clicks,reach,actions,action_values'
          : 'campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,clicks,reach,actions,action_values';
    const url = graphUrl(`act_${adAccountId}/insights`);
    url.searchParams.set('level', level);
    url.searchParams.set('time_increment', '1');
    url.searchParams.set('time_range', JSON.stringify({ since: from, until: to }));
    url.searchParams.set('fields', fields);
    url.searchParams.set('limit', '500');
    url.searchParams.set('access_token', token);
    if (breakdown) url.searchParams.set('breakdowns', breakdown);
    const levelStatuses = graphStatuses(statuses, level);
    if (levelStatuses.length) {
      const field =
        level === 'adset' ? 'adset.effective_status' : level === 'ad' ? 'ad.effective_status' : 'campaign.effective_status';
      url.searchParams.set(
        'filtering',
        JSON.stringify([{ field, operator: 'IN', value: levelStatuses }]),
      );
    }
    return this.collectPages(url);
  }

  private async collectPages(first: URL): Promise<Array<Record<string, unknown>>> {
    const rows: Array<Record<string, unknown>> = [];
    let url: URL | null = first;
    for (let page = 0; page < MAX_PAGES && url; page += 1) {
      const body = await this.getJson(url);
      if (body && typeof body === 'object' && 'error' in body) {
        throw new BadRequestException(metaErrorMessage(body, 'Meta request failed'));
      }
      const data = (body as { data?: unknown; paging?: { next?: string } }).data;
      if (Array.isArray(data)) {
        rows.push(...(data as Array<Record<string, unknown>>));
      }
      url = safeGraphNext((body as { paging?: { next?: string } }).paging?.next);
    }
    return rows;
  }

  private async upsertInsights(
    organizationId: string,
    adAccountId: string,
    level: MetaAdsLevel,
    rows: Array<Record<string, unknown>>,
    status: Record<MetaAdsLevel, Map<string, string>>,
    locationField: '' | 'region' = '',
    dailyBudget: Map<string, number> = new Map(),
    statuses: string[] = [],
    objectives: Map<string, string> = new Map(),
  ): Promise<number> {
    let saved = 0;
    for (const row of rows) {
      const objectId = String(
        row[level === 'campaign' ? 'campaign_id' : level === 'adset' ? 'adset_id' : 'ad_id'] ?? '',
      );
      const date = String(row['date_start'] ?? '');
      const location =
        locationField === 'region' ? String(row['region'] ?? '').trim().slice(0, 120) : '';
      if (!objectId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (locationField === 'region' && !location) continue;
      const objectStatus = status[level].get(objectId) ?? null;
      const allowed = graphStatuses(statuses, level);
      if (allowed.length && objectStatus && !allowed.includes(objectStatus)) continue;
      const objectName = String(
        row[level === 'campaign' ? 'campaign_name' : level === 'adset' ? 'adset_name' : 'ad_name'] ??
          objectId,
      );
      const data = {
        objectName: objectName.slice(0, 300),
        campaignId: text(row['campaign_id']),
        campaignName: text(row['campaign_name']),
        adsetId: text(row['adset_id']),
        adsetName: text(row['adset_name']),
        status: objectStatus,
        location,
        gender: '',
        age: '',
        objective: objectives.get(String(row['campaign_id'] ?? objectId)) ?? '',
        dailyBudget:
          level !== 'ad' && dailyBudget.has(objectId)
            ? new Prisma.Decimal(dailyBudget.get(objectId)!)
            : null,
        spend: new Prisma.Decimal(Number(row['spend']) || 0),
        impressions: int(row['impressions']),
        clicks: int(row['clicks']),
        reach: int(row['reach']),
        purchases: Math.round(metaActionValue(row['actions'])),
        purchaseValue: new Prisma.Decimal(metaActionValue(row['action_values'])),
      };
      await this.prisma.metaAdsInsight.upsert({
        where: {
          organizationId_level_objectId_date_location_gender_age: {
            organizationId,
            level,
            objectId,
            date,
            location,
            gender: '',
            age: '',
          },
        },
        create: { organizationId, adAccountId, level, objectId, date, ...data },
        update: { adAccountId, ...data },
      });
      saved += 1;
    }
    return saved;
  }

  /** Replaces age-gender rows for the campaigns Meta returned. Totals and location rows stay. */
  private async replaceAudienceInsights(
    organizationId: string,
    adAccountId: string,
    from: string,
    to: string,
    rows: Array<Record<string, unknown>>,
    status: Map<string, string>,
    dailyBudget: Map<string, number>,
    statuses: string[],
    objectives: Map<string, string>,
  ): Promise<number> {
    const allowed = graphStatuses(statuses, 'campaign');
    const pending: Array<Prisma.MetaAdsInsightCreateManyInput> = [];
    const campaignIds = new Set<string>();
    for (const row of rows) {
      const objectId = String(row['campaign_id'] ?? '');
      const date = String(row['date_start'] ?? '');
      const gender = String(row['gender'] ?? '').trim().toLowerCase().slice(0, 40);
      const age = String(row['age'] ?? '').trim().slice(0, 40);
      if (!objectId || !gender || !age || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const objectStatus = status.get(objectId) ?? null;
      if (allowed.length && objectStatus && !allowed.includes(objectStatus)) continue;
      campaignIds.add(objectId);
      const spend = Number(row['spend']) || 0;
      const impressions = int(row['impressions']);
      const clicks = int(row['clicks']);
      const purchases = Math.round(metaActionValue(row['actions']));
      const purchaseValue = metaActionValue(row['action_values']);
      if (!spend && !impressions && !clicks && !purchases && !purchaseValue) continue;
      pending.push({
        organizationId,
        adAccountId,
        level: 'campaign',
        objectId,
        objectName: String(row['campaign_name'] ?? objectId).slice(0, 300),
        campaignId: text(row['campaign_id']),
        campaignName: text(row['campaign_name']),
        status: objectStatus,
        location: '',
        gender,
        age,
        objective: objectives.get(objectId) ?? '',
        dailyBudget: dailyBudget.has(objectId) ? new Prisma.Decimal(dailyBudget.get(objectId)!) : null,
        date,
        spend: new Prisma.Decimal(spend),
        impressions,
        clicks,
        reach: int(row['reach']),
        purchases,
        purchaseValue: new Prisma.Decimal(purchaseValue),
      });
    }
    const ids = [...campaignIds];
    for (let index = 0; index < ids.length; index += 200) {
      await this.prisma.metaAdsInsight.deleteMany({
        where: {
          organizationId,
          adAccountId,
          level: 'campaign',
          objectId: { in: ids.slice(index, index + 200) },
          date: { gte: from, lte: to },
          gender: { not: '' },
        },
      });
    }
    for (let index = 0; index < pending.length; index += 500) {
      await this.prisma.metaAdsInsight.createMany({ data: pending.slice(index, index + 500) });
    }
    return pending.length;
  }

  private async applyObjectives(
    organizationId: string,
    from: string,
    to: string,
    objectives: Map<string, string>,
  ): Promise<void> {
    const groups = new Map<string, string[]>();
    for (const [id, objective] of objectives) {
      const list = groups.get(objective) ?? [];
      list.push(id);
      groups.set(objective, list);
    }
    for (const [objective, ids] of groups) {
      for (let index = 0; index < ids.length; index += 200) {
        await this.prisma.metaAdsInsight.updateMany({
          where: {
            organizationId,
            campaignId: { in: ids.slice(index, index + 200) },
            date: { gte: from, lte: to },
          },
          data: { objective },
        });
      }
    }
  }

  private async getJson(url: URL): Promise<unknown> {
    let lastMessage = 'Meta did not respond in time. Try again.';
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
        const body = await response.json().catch(() => null);
        if (isTransientMetaError(body) && attempt < 2) {
          await wait(3_000 * (attempt + 1));
          continue;
        }
        return body;
      } catch (error) {
        const timeout = error instanceof Error && error.name === 'TimeoutError';
        lastMessage = timeout ? 'Meta did not respond in time. Try again.' : 'Could not reach Meta.';
        if (attempt === 2) {
          throw new BadRequestException(lastMessage);
        }
        await wait(3_000 * (attempt + 1));
      }
    }
    throw new BadRequestException(lastMessage);
  }
}

function graphStatuses(selected: string[], level: MetaAdsLevel): string[] {
  if (!selected.length) return [];
  const values = new Set(selected);
  if (selected.includes('PAUSED') && level !== 'campaign') {
    values.add('CAMPAIGN_PAUSED');
    if (level === 'ad') values.add('ADSET_PAUSED');
  }
  return [...values];
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientMetaError(body: unknown): boolean {
  if (!body || typeof body !== 'object' || !('error' in body)) return false;
  const error = (body as { error?: { code?: number; message?: string } }).error;
  const code = error?.code;
  if (code === 1 || code === 2 || code === 4 || code === 17) return true;
  return /temporarily unavailable|unknown error|please retry/i.test(error?.message ?? '');
}

type CampaignTotal = {
  campaignId: string;
  campaignName: string;
  adAccountId: string;
  status: string | null;
  dailyBudget: number | null;
  spend: number;
  impressions: number;
  clicks: number;
  purchases: number;
  purchaseValue: number;
};

function emptyMetrics(): CampaignTotal {
  return {
    campaignId: '',
    campaignName: '',
    adAccountId: '',
    status: null,
    dailyBudget: null,
    spend: 0,
    impressions: 0,
    clicks: 0,
    purchases: 0,
    purchaseValue: 0,
  };
}

const LIST_SORT_KEYS = new Set([
  'objectName',
  'status',
  'campaignName',
  'adsetName',
  'purchases',
  'costPerPurchase',
  'spend',
  'purchaseValue',
  'roas',
  'ctr',
  'cpm',
  'dailyBudget',
]);

function compareListRows(a: object, b: object, sort: string, desc: boolean): number {
  const left = (a as Record<string, unknown>)[sort];
  const right = (b as Record<string, unknown>)[sort];
  const result =
    typeof left === 'string' || typeof right === 'string'
      ? String(left ?? '').localeCompare(String(right ?? ''))
      : Number(left ?? 0) - Number(right ?? 0);
  return desc ? -result : result;
}

function listMetrics(
  spend: number,
  impressions: number,
  clicks: number,
  purchases: number,
  purchaseValue: number,
) {
  return {
    purchases,
    costPerPurchase: rate(spend, purchases),
    spend,
    purchaseValue,
    roas: rate(purchaseValue, spend),
    ctr: rate(clicks, impressions, 100),
    cpm: rate(spend, impressions, 1000),
  };
}

function metricsOf(row: CampaignTotal) {
  return {
    purchases: row.purchases,
    costPerPurchase: rate(row.spend, row.purchases),
    spend: row.spend,
    purchaseValue: row.purchaseValue,
    roas: rate(row.purchaseValue, row.spend),
    ctr: rate(row.clicks, row.impressions, 100),
    cpm: rate(row.spend, row.impressions, 1000),
    impressions: row.impressions,
    clicks: row.clicks,
  };
}

function matchesCpr(
  value: number,
  op: 'gte' | 'eq' | 'lte' | undefined,
  target: number | undefined,
): boolean {
  if (!op || target == null || Number.isNaN(target)) return true;
  if (op === 'gte') return value >= target;
  if (op === 'lte') return value <= target;
  return Math.abs(value - target) < 0.005;
}

function num(value: Prisma.Decimal | null | undefined): number {
  return value == null ? 0 : Number(value);
}

function int(value: unknown): number {
  return Math.max(0, Math.round(Number(value) || 0));
}

function text(value: unknown): string | null {
  const trimmed = String(value ?? '').trim();
  return trimmed ? trimmed.slice(0, 300) : null;
}
