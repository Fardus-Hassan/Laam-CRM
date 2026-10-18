/**
 * Local-only dashboard sample rows (orders, team, KPI).
 * Does not touch production. Prefix DL- so it is idempotent.
 * Run from repo: node apps/api/scripts/seed-dashboard-local.mjs
 */
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const PREFIX = 'DL-';
const AGENT_PASSWORD = 'LocalDash2026!';
const PLATFORM_SLUG = 'platform';

function dhakaDate(dayOffset, hour = 10) {
  const shifted = new Date(Date.now() + 6 * 60 * 60 * 1000);
  shifted.setUTCDate(shifted.getUTCDate() + dayOffset);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  const h = String(((hour % 12) + 8) % 24).padStart(2, '0');
  return new Date(`${y}-${m}-${d}T${h}:20:00+06:00`);
}

function pick(list, i) {
  return list[i % list.length];
}

async function main() {
  const org = await prisma.organization.findFirst({
    where: { slug: { not: PLATFORM_SLUG }, status: 'active' },
    orderBy: { createdAt: 'asc' },
  });
  if (!org) {
    throw new Error('No tenant organization. Create an org / login tenant first.');
  }

  const existing = await prisma.order.findMany({
    where: { organizationId: org.id, orderNumber: { startsWith: PREFIX } },
    select: { id: true },
  });
  const oldIds = existing.map((row) => row.id);
  if (oldIds.length) {
    await prisma.followup.deleteMany({
      where: { organizationId: org.id, orderId: { in: oldIds } },
    });
    await prisma.order.deleteMany({
      where: { organizationId: org.id, id: { in: oldIds } },
    });
  }
  await prisma.customer.deleteMany({
    where: { organizationId: org.id, customerNumber: { startsWith: PREFIX } },
  });

  const passwordHash = await bcrypt.hash(AGENT_PASSWORD, 10);
  const agentSpecs = [
    { email: 'dash.agent1@local.test', name: 'Nusrat Agent' },
    { email: 'dash.agent2@local.test', name: 'Imran Agent' },
    { email: 'dash.agent3@local.test', name: 'Mitu Agent' },
  ];
  const agents = [];
  for (const spec of agentSpecs) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      create: {
        email: spec.email,
        name: spec.name,
        passwordHash,
        systemRole: 'sales_rep',
        status: 'active',
        organizationId: org.id,
      },
      update: {
        name: spec.name,
        passwordHash,
        systemRole: 'sales_rep',
        status: 'active',
        organizationId: org.id,
      },
    });
    agents.push(user);
  }

  let team = await prisma.team.findFirst({
    where: { organizationId: org.id, name: 'Dashboard Local Team' },
  });
  if (!team) {
    team = await prisma.team.create({
      data: {
        organizationId: org.id,
        name: 'Dashboard Local Team',
        leaderUserId: agents[0].id,
      },
    });
  } else {
    await prisma.team.update({
      where: { id: team.id },
      data: { leaderUserId: agents[0].id },
    });
  }
  await prisma.user.updateMany({
    where: { id: { in: agents.map((row) => row.id) } },
    data: { teamId: team.id },
  });

  let store = await prisma.websiteStore.findFirst({
    where: { organizationId: org.id, slug: 'dash-local-shop' },
  });
  if (!store) {
    store = await prisma.websiteStore.create({
      data: {
        organizationId: org.id,
        name: 'Local shop',
        slug: 'dash-local-shop',
        platform: 'custom',
        enabled: true,
        ingestTokenHash: createHash('sha256').update('dash-local-seed').digest('hex'),
      },
    });
  }

  let plan = await prisma.incentivePlan.findFirst({
    where: { organizationId: org.id, slug: 'dash-local-orders' },
  });
  if (!plan) {
    plan = await prisma.incentivePlan.create({
      data: {
        organizationId: org.id,
        orgTeamId: team.id,
        name: 'Local order count',
        slug: 'dash-local-orders',
        metricType: 'order_count',
        metricConfig: {
          includeStatuses: [
            'pending',
            'confirmed',
            'delivered',
            'completed',
            'in_courier',
          ],
        },
        isActive: true,
        slabs: {
          create: [
            { label: '80 orders', monthlyTarget: 80, incentiveBdt: 3000, sortOrder: 0 },
            { label: '120 orders', monthlyTarget: 120, incentiveBdt: 6000, sortOrder: 1 },
            { label: '160 orders', monthlyTarget: 160, incentiveBdt: 10000, sortOrder: 2 },
          ],
        },
      },
    });
  }
  const dhakaNow = new Date(Date.now() + 6 * 60 * 60 * 1000);
  const monthStart = new Date(
    Date.UTC(dhakaNow.getUTCFullYear(), dhakaNow.getUTCMonth(), 1),
  );
  for (const agent of agents) {
    const existingAssign = await prisma.incentiveAssignment.findFirst({
      where: { organizationId: org.id, userId: agent.id, planId: plan.id },
    });
    if (!existingAssign) {
      await prisma.incentiveAssignment.create({
        data: {
          organizationId: org.id,
          planId: plan.id,
          agentName: agent.name,
          userId: agent.id,
          startsOn: monthStart,
          isActive: true,
        },
      });
    }
  }

  const statuses = [
    'pending',
    'pending',
    'confirmed',
    'confirmed',
    'delivered',
    'in_courier',
    'hold',
    'cancelled',
    'returned',
    'incomplete',
  ];
  const sources = ['facebook', 'website', 'call', 'landing_page', 'campaign'];
  const districts = ['Dhaka', 'Chittagong', 'Gazipur', 'Sylhet', 'Khulna', 'Rajshahi'];
  const products = [
    { name: 'Sidr honey 500g', price: 1850 },
    { name: 'Ajwa dates 1kg', price: 2200 },
    { name: 'Gift combo', price: 3200 },
    { name: 'Wild honey 250g', price: 950 },
  ];
  const names = [
    'Rahim Uddin',
    'Fatema Akter',
    'Karim Hassan',
    'Nusrat Jahan',
    'Sakib Ahmed',
    'Mitu Rahman',
  ];

  const orders = [];
  for (let i = 0; i < 140; i += 1) {
    const day = i < 18 ? 0 : i < 30 ? -1 : -((i % 16) + 1);
    const createdAt = dhakaDate(day, i);
    const status = pick(statuses, i);
    const agent = i % 11 === 0 ? null : pick(agents, i);
    const product = pick(products, i);
    const qty = 1 + (i % 3);
    const amount = product.price * qty;
    const district = pick(districts, i);
    const booked = ['delivered', 'in_courier', 'returned'].includes(status);
    const bookFail = status === 'pending' && i % 17 === 0;
    orders.push({
      i,
      createdAt,
      status,
      agent,
      product,
      qty,
      amount,
      district,
      booked,
      bookFail,
      incomplete: status === 'incomplete',
    });
  }

  for (const row of orders) {
    const phone = `0171${String(1000000 + row.i).slice(-7)}`;
    const customer = await prisma.customer.create({
      data: {
        organizationId: org.id,
        customerNumber: `${PREFIX}C${String(row.i).padStart(4, '0')}`,
        phone,
        phoneNormalized: phone,
        name: pick(names, row.i),
        district: row.district,
        source: pick(sources, row.i),
      },
    });
    const order = await prisma.order.create({
      data: {
        organizationId: org.id,
        orderNumber: `${PREFIX}${String(row.i + 1).padStart(4, '0')}`,
        status: row.status,
        customerName: customer.name,
        customerPhone: phone,
        customerId: customer.id,
        source: pick(sources, row.i),
        itemsCount: row.qty,
        subtotal: row.amount,
        amount: row.amount,
        paymentStatus: row.status === 'delivered' ? 'collected' : 'cod',
        assignedAgentName: row.agent?.name ?? null,
        assignedUserId: row.agent?.id ?? null,
        orderCreditUserId: row.agent?.id ?? null,
        orderCreditAgentName: row.agent?.name ?? null,
        shippingArea: row.district,
        district: row.district,
        websiteStoreId: store.id,
        createdAt: row.createdAt,
        orderDate: row.createdAt,
        courierProvider: row.booked || row.bookFail ? pick(['pathao', 'carrybee'], row.i) : null,
        courierConsignmentId: row.booked ? `CB-${row.i}` : null,
        courierBookedAt: row.booked ? row.createdAt : null,
        courierSubmitError: row.bookFail ? 'Pathao: store credentials not ready' : null,
        courierSubmitFailedAt: row.bookFail ? row.createdAt : null,
        incompleteReason: row.incomplete ? 'abandoned' : null,
        incompleteAt: row.incomplete ? row.createdAt : null,
        lineItems: {
          create: {
            organizationId: org.id,
            productName: row.product.name,
            quantity: row.qty,
            unitPrice: row.product.price,
            lineTotal: row.amount,
          },
        },
      },
    });

    if (row.status === 'hold' || row.i % 23 === 0) {
      await prisma.followup.create({
        data: {
          organizationId: org.id,
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerId: customer.id,
          customerNumber: customer.customerNumber,
          scheduleDate: dhakaDate(row.i % 5 === 0 ? 0 : -1, 9),
          name: customer.name,
          phone,
          district: row.district,
          followupStatus: 'no_status',
          source: order.source,
          assignedAgentName: row.agent?.name ?? null,
        },
      });
    }
  }

  const variant = await prisma.productVariant.findFirst({
    where: { organizationId: org.id },
    orderBy: { createdAt: 'asc' },
  });
  if (variant) {
    await prisma.productVariant.update({
      where: { id: variant.id },
      data: { stock: 2, reorderLevel: 10 },
    });
  }

  console.log(`Dashboard local seed ready for org ${org.slug}`);
  console.log(`Orders: ${orders.length} tagged ${PREFIX}*`);
  console.log('Agent login (local only):');
  console.log(`  ${agentSpecs[0].email} / ${AGENT_PASSWORD}`);
  console.log('Org admin dashboard also shows these orders in the date range.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
