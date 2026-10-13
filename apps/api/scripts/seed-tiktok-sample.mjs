/**
 * Local sample TikTok rows so the pages can be opened before a real token exists.
 * Does not run in production. Safe to run again: it replaces only advertiser id "sample".
 */
if (process.env.NODE_ENV === 'production') {
  console.error('Sample seed is local only');
  process.exit(1);
}
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const advertiserId = 'sample';

function ymd(offset) {
  const date = new Date(Date.now() + offset * 86_400_000 + 6 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

const today = ymd(0);
const yesterday = ymd(-1);

const campaigns = [
  {
    id: '710000000000000101',
    name: 'Qibla Finder',
    objective: 'PRODUCT_SALES',
    status: 'ACTIVE',
    budget: 40,
    today: { spend: 18.4, impressions: 9200, clicks: 210, purchases: 6, value: 96 },
    yesterday: { spend: 15.2, impressions: 8100, clicks: 170, purchases: 4, value: 64 },
  },
  {
    id: '710000000000000102',
    name: 'Natural Demand',
    objective: 'TRAFFIC',
    status: 'ACTIVE',
    budget: null,
    today: { spend: 22.1, impressions: 14000, clicks: 430, purchases: 3, value: 41 },
    yesterday: { spend: 19.4, impressions: 12100, clicks: 360, purchases: 2, value: 28 },
  },
  {
    id: '710000000000000103',
    name: 'Advantage Shop',
    objective: 'PRODUCT_SALES',
    status: 'PAUSED',
    budget: 25,
    today: { spend: 4.2, impressions: 2100, clicks: 40, purchases: 0, value: 0 },
    yesterday: { spend: 11.8, impressions: 6400, clicks: 120, purchases: 2, value: 33 },
  },
];

const groups = [
  {
    id: '710000000000000201',
    name: 'Broad 18-34',
    campaignId: '710000000000000101',
    status: 'ACTIVE',
    budget: null,
    today: { spend: 18.4, impressions: 9200, clicks: 210, purchases: 6, value: 96 },
    yesterday: { spend: 15.2, impressions: 8100, clicks: 170, purchases: 4, value: 64 },
  },
  {
    id: '710000000000000202',
    name: 'Dhaka interest',
    campaignId: '710000000000000102',
    status: 'ACTIVE',
    budget: 15,
    today: { spend: 12.4, impressions: 8000, clicks: 250, purchases: 2, value: 26 },
    yesterday: { spend: 10.1, impressions: 7000, clicks: 200, purchases: 1, value: 14 },
  },
  {
    id: '710000000000000203',
    name: 'Lookalike buyers',
    campaignId: '710000000000000102',
    status: 'ACTIVE',
    budget: 12,
    today: { spend: 9.7, impressions: 6000, clicks: 180, purchases: 1, value: 15 },
    yesterday: { spend: 9.3, impressions: 5100, clicks: 160, purchases: 1, value: 14 },
  },
  {
    id: '710000000000000204',
    name: 'Catalog',
    campaignId: '710000000000000103',
    status: 'PAUSED',
    budget: null,
    today: { spend: 4.2, impressions: 2100, clicks: 40, purchases: 0, value: 0 },
    yesterday: { spend: 11.8, impressions: 6400, clicks: 120, purchases: 2, value: 33 },
  },
];

const ads = [
  {
    id: '710000000000000301',
    name: 'Qibla video',
    campaignId: '710000000000000101',
    adgroupId: '710000000000000201',
    status: 'ACTIVE',
    today: { spend: 11, impressions: 5400, clicks: 130, purchases: 4, value: 62 },
    yesterday: { spend: 9.1, impressions: 4800, clicks: 100, purchases: 3, value: 48 },
  },
  {
    id: '710000000000000302',
    name: 'Qibla image',
    campaignId: '710000000000000101',
    adgroupId: '710000000000000201',
    status: 'ACTIVE',
    today: { spend: 7.4, impressions: 3800, clicks: 80, purchases: 2, value: 34 },
    yesterday: { spend: 6.1, impressions: 3300, clicks: 70, purchases: 1, value: 16 },
  },
  {
    id: '710000000000000303',
    name: 'Demand clip',
    campaignId: '710000000000000102',
    adgroupId: '710000000000000202',
    status: 'ACTIVE',
    today: { spend: 12.4, impressions: 8000, clicks: 250, purchases: 2, value: 26 },
    yesterday: { spend: 10.1, impressions: 7000, clicks: 200, purchases: 1, value: 14 },
  },
];

function row(level, item, date, stats) {
  const campaign = campaigns.find((entry) => entry.id === (item.campaignId ?? item.id));
  const group = groups.find((entry) => entry.id === item.adgroupId);
  return {
    advertiserId,
    level,
    objectId: item.id,
    objectName: item.name,
    campaignId: item.campaignId ?? item.id,
    campaignName: campaign?.name ?? item.name,
    adgroupId: item.adgroupId ?? (level === 'adgroup' ? item.id : null),
    adgroupName: level === 'ad' ? group?.name ?? null : level === 'adgroup' ? item.name : null,
    status: item.status,
    objective: campaign?.objective ?? '',
    dailyBudget: item.budget ?? null,
    date,
    spend: stats.spend,
    impressions: stats.impressions,
    clicks: stats.clicks,
    reach: Math.round(stats.impressions * 0.72),
    purchases: stats.purchases,
    purchaseValue: stats.value,
  };
}

const org = await prisma.organization.findFirst({
  where: { metaAdsSettings: { isNot: null } },
  select: { id: true },
});
const fallback = org ?? (await prisma.organization.findFirst({ select: { id: true } }));
if (!fallback) {
  console.error('No organization found');
  process.exit(1);
}

const existing = await prisma.tikTokAdsSettings.findUnique({ where: { organizationId: fallback.id } });
const names = { ...((existing?.accountNames ?? {})), [advertiserId]: 'Sample shop (local)' };
const advertiserIds = [...new Set([...(existing?.advertiserIds ?? []), advertiserId])];
await prisma.tikTokAdsSettings.upsert({
  where: { organizationId: fallback.id },
  create: {
    organizationId: fallback.id,
    enabled: false,
    advertiserIds,
    currency: 'USD',
    accountNames: names,
  },
  update: { accountNames: names, advertiserIds },
});

await prisma.tikTokAdsInsight.deleteMany({
  where: { organizationId: fallback.id, advertiserId },
});

const data = [];
for (const item of campaigns) {
  data.push(row('campaign', item, today, item.today), row('campaign', item, yesterday, item.yesterday));
}
for (const item of groups) {
  data.push(row('adgroup', item, today, item.today), row('adgroup', item, yesterday, item.yesterday));
}
for (const item of ads) {
  data.push(row('ad', item, today, item.today), row('ad', item, yesterday, item.yesterday));
}

await prisma.tikTokAdsInsight.createMany({
  data: data.map((item) => ({ organizationId: fallback.id, ...item })),
});

console.log(`Sample TikTok rows: ${data.length} for ${today} and ${yesterday}`);
await prisma.$disconnect();
