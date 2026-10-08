/**
 * Local-only Meta dashboard + Real Sales demo.
 * Safe to run again: replaces rows for the two demo ad accounts and META-DEMO orders.
 * Does not replace a saved Meta access token.
 *
 * Run: node --env-file=.env apps/api/scripts/seed-meta-demo.cjs
 */
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const ACCOUNTS = [
  { id: '118200000000001', name: 'Laam Honey BD' },
  { id: '118200000000002', name: 'Laam Dates BD' },
];

const CAMPAIGNS = [
  {
    id: '120211000000000101',
    name: 'Eid Honey - Prospecting',
    account: ACCOUNTS[0].id,
    status: 'ACTIVE',
    budget: 5000,
    spend: 4200,
    regions: [
      ['Dhaka', 0.62],
      ['Chattogram', 0.24],
      ['Sylhet', 0.14],
    ],
  },
  {
    id: '120211000000000102',
    name: 'Dates Retargeting',
    account: ACCOUNTS[0].id,
    status: 'ACTIVE',
    budget: 2500,
    spend: 1800,
    regions: [
      ['Dhaka', 0.7],
      ['Rajshahi', 0.3],
    ],
  },
  {
    id: '120211000000000201',
    name: 'Ramadan Combo',
    account: ACCOUNTS[1].id,
    status: 'PAUSED',
    budget: 8000,
    spend: 900,
    regions: [
      ['Dhaka', 0.4],
      ['Khulna', 0.35],
      ['Sylhet', 0.25],
    ],
  },
  {
    id: '120211000000000202',
    name: 'Lookalike - Outside Dhaka',
    account: ACCOUNTS[1].id,
    status: 'ACTIVE',
    budget: null,
    spend: 2600,
    regions: [
      ['Chattogram', 0.45],
      ['Rajshahi', 0.3],
      ['Khulna', 0.25],
    ],
  },
];

const ADSETS = [
  { id: '238211000000000011', name: 'Honey - Dhaka 25-44', campaign: CAMPAIGNS[0], status: 'ACTIVE' },
  { id: '238211000000000012', name: 'Honey - Broad BD', campaign: CAMPAIGNS[0], status: 'ACTIVE' },
  { id: '238211000000000021', name: 'Dates - Website visitors', campaign: CAMPAIGNS[1], status: 'ACTIVE' },
  { id: '238211000000000031', name: 'Combo - Advantage+', campaign: CAMPAIGNS[2], status: 'PAUSED' },
  { id: '238211000000000041', name: 'Lookalike 1%', campaign: CAMPAIGNS[3], status: 'ACTIVE' },
];

const ADS = [
  { id: '239211000000000111', name: 'Honey jar - carousel', adset: ADSETS[0] },
  { id: '239211000000000112', name: 'Honey - customer review', adset: ADSETS[0] },
  { id: '239211000000000211', name: 'Dates box - video', adset: ADSETS[2] },
  { id: '239211000000000411', name: 'Lookalike - static', adset: ADSETS[4] },
];

const ORDER_STATUSES = [
  'incomplete',
  'pending',
  'confirmed',
  'processing',
  'in_courier',
  'delivered',
  'returned',
  'cancelled',
  'hold',
];

const DISTRICTS = ['Dhaka', 'Chattogram', 'Sylhet', 'Rajshahi', 'Khulna'];
const NAMES = ['Nusrat Jahan', 'Imran Hossain', 'Mitu Akter', 'Sabbir Rahman', 'Lamia Khan', 'Farhan Kabir'];

function dhakaToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

function addDays(ymd, days) {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function wave(dayIndex, scale) {
  const weekday = new Date(`${addDays(dhakaToday(), -dayIndex)}T00:00:00Z`).getUTCDay();
  const weekend = weekday === 5 || weekday === 6 ? 1.35 : 1;
  return scale * weekend * (0.72 + ((dayIndex * 17) % 10) / 25);
}

function insight(orgId, level, object, day, location, spendScale) {
  const spend = Math.round(wave(day.index, spendScale) * (location ? location.share : 1));
  const impressions = spend * 42;
  const clicks = Math.round(impressions * 0.018);
  const purchases = Math.max(0, Math.round(spend / 380));
  return {
    organizationId: orgId,
    adAccountId: object.account,
    level,
    objectId: object.id,
    objectName: object.name,
    campaignId: object.campaignId,
    campaignName: object.campaignName,
    adsetId: object.adsetId ?? null,
    adsetName: object.adsetName ?? null,
    status: object.status,
    location: location ? location.name : '',
    dailyBudget: object.budget ?? null,
    date: day.ymd,
    spend,
    impressions,
    clicks,
    reach: Math.round(impressions * 0.8),
    purchases: location ? Math.max(0, Math.round(purchases * location.share)) : purchases,
    purchaseValue: purchases * 1450 * (location ? location.share : 1),
  };
}

async function main() {
  const org = await prisma.organization.findUnique({ where: { slug: 'laam' } });
  if (!org) throw new Error('Laam org was not found. Run pnpm db:seed first.');

  const today = dhakaToday();
  const days = Array.from({ length: 21 }, (_, index) => ({
    index,
    ymd: addDays(today, -index),
  }));

  const existing = await prisma.metaAdsSettings.findUnique({ where: { organizationId: org.id } });
  const names = { ...(existing?.accountNames ?? {}) };
  for (const account of ACCOUNTS) names[account.id] = account.name;
  const accountIds = [...new Set([...(existing?.adAccountIds ?? []), ...ACCOUNTS.map((account) => account.id)])];
  await prisma.metaAdsSettings.upsert({
    where: { organizationId: org.id },
    create: {
      organizationId: org.id,
      enabled: false,
      adAccountIds: accountIds,
      accountNames: names,
      lastSyncAt: new Date(),
    },
    update: {
      adAccountIds: accountIds,
      accountNames: names,
      lastSyncAt: new Date(),
      lastError: null,
    },
  });

  await prisma.metaAdsInsight.deleteMany({
    where: { organizationId: org.id, adAccountId: { in: ACCOUNTS.map((account) => account.id) } },
  });
  await prisma.order.deleteMany({
    where: { organizationId: org.id, orderNumber: { startsWith: 'META-DEMO-' } },
  });

  const rows = [];
  for (const day of days) {
    for (const campaign of CAMPAIGNS) {
      const object = {
        ...campaign,
        account: campaign.account,
        campaignId: campaign.id,
        campaignName: campaign.name,
      };
      rows.push(insight(org.id, 'campaign', object, day, null, campaign.spend / 21));
      for (const [name, share] of campaign.regions) {
        rows.push(insight(org.id, 'campaign', object, day, { name, share }, campaign.spend / 21));
      }
    }
    for (const adset of ADSETS) {
      rows.push(
        insight(
          org.id,
          'adset',
          {
            id: adset.id,
            name: adset.name,
            account: adset.campaign.account,
            status: adset.status,
            budget: null,
            campaignId: adset.campaign.id,
            campaignName: adset.campaign.name,
            adsetId: adset.id,
            adsetName: adset.name,
          },
          day,
          null,
          adset.campaign.spend / 40,
        ),
      );
    }
    for (const ad of ADS) {
      rows.push(
        insight(
          org.id,
          'ad',
          {
            id: ad.id,
            name: ad.name,
            account: ad.adset.campaign.account,
            status: ad.adset.status,
            budget: null,
            campaignId: ad.adset.campaign.id,
            campaignName: ad.adset.campaign.name,
            adsetId: ad.adset.id,
            adsetName: ad.adset.name,
          },
          day,
          null,
          ad.adset.campaign.spend / 70,
        ),
      );
    }
  }
  await prisma.metaAdsInsight.createMany({ data: rows });

  const orders = [];
  let serial = 1;
  for (const day of days) {
    CAMPAIGNS.forEach((campaign, campaignIndex) => {
      const count = campaign.status === 'PAUSED' ? 1 : 3;
      for (let n = 0; n < count; n += 1) {
        const status = ORDER_STATUSES[(serial + campaignIndex) % ORDER_STATUSES.length];
        const booked = ['in_courier', 'delivered', 'returned', 'confirmed'].includes(status);
        const district = DISTRICTS[(serial + n) % DISTRICTS.length];
        orders.push({
          organizationId: org.id,
          orderNumber: `META-DEMO-${String(serial).padStart(4, '0')}`,
          status,
          customerName: NAMES[serial % NAMES.length],
          customerPhone: `017${String(10000000 + serial)}`,
          source: 'facebook',
          itemsCount: 1 + (serial % 3),
          amount: 890 + ((serial * 137) % 3600),
          paymentStatus: 'cod',
          shippingArea: district,
          district,
          orderDate: new Date(`${day.ymd}T${String(8 + (serial % 10)).padStart(2, '0')}:15:00+06:00`),
          utmSource: 'facebook',
          utmMedium: 'paid',
          utmCampaign: campaign.id,
          utmId: serial % 5 === 0 ? campaign.id : null,
          courierConsignmentId: booked ? `DEMO-${campaignIndex}${serial}` : null,
          courierBookedAt: booked ? new Date(`${day.ymd}T12:00:00+06:00`) : null,
        });
        serial += 1;
      }
    });
    if (day.index % 3 === 0) {
      orders.push({
        organizationId: org.id,
        orderNumber: `META-DEMO-${String(serial).padStart(4, '0')}`,
        status: 'pending',
        customerName: 'Unmatched UTM',
        customerPhone: `018${String(10000000 + serial)}`,
        source: 'facebook',
        itemsCount: 1,
        amount: 1200,
        paymentStatus: 'cod',
        shippingArea: 'Dhaka',
        district: 'Dhaka',
        orderDate: new Date(`${day.ymd}T16:00:00+06:00`),
        utmSource: 'facebook',
        utmCampaign: 'eid-honey-sale',
      });
      serial += 1;
    }
  }
  await prisma.order.createMany({ data: orders });
  console.log(`Meta demo ready for laam: ${rows.length} insight rows, ${orders.length} orders, through ${today}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
