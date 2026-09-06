/**
 * Live DB check for dashboard layout persistence (no tokens printed).
 * Usage (from repo root): pnpm --filter api exec node ./scripts/check-dashboard-layout.mjs
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const layoutMod = await import(
  pathToFileURL(
    path.join(root, 'packages/types/dist/lib/dashboard-layout.js'),
  ).href
);
const templateMod = await import(
  pathToFileURL(
    path.join(root, 'packages/types/dist/lib/dashboard-template.js'),
  ).href
);

const { defaultLayoutForTemplate, mergeDashboardLayout } = layoutMod;
const { ROLE_DASHBOARD_TEMPLATE } = templateMod;

const prisma = new PrismaClient();
const results = [];

function pass(name) {
  results.push({ name, ok: true });
  console.log(`PASS  ${name}`);
}

function fail(name, err) {
  results.push({ name, ok: false, err: String(err) });
  console.error(`FAIL  ${name}: ${err}`);
}

try {
  const org = await prisma.organization.findFirst({
    select: { id: true, settings: true },
    orderBy: { createdAt: 'asc' },
  });

  if (!org) {
    fail('org-exists', 'No organization in database');
    process.exit(1);
  }

  const previous = org.settings;
  const template = ROLE_DASHBOARD_TEMPLATE.org_admin;
  const defaults = defaultLayoutForTemplate(template);

  if (defaults.widgets.length < 5) {
    fail('default-widgets', `expected >=5 widgets, got ${defaults.widgets.length}`);
  } else {
    pass(`default-widgets (${defaults.widgets.length})`);
  }

  const widgets = defaults.widgets.map((w) =>
    w.id === 'alerts' ? { ...w, visible: false } : w,
  );

  const updatedAt = new Date().toISOString();
  const current =
    previous && typeof previous === 'object' && !Array.isArray(previous)
      ? { ...previous }
      : {};

  await prisma.organization.update({
    where: { id: org.id },
    data: {
      settings: {
        ...current,
        dashboardLayoutsByRole: {
          ...(current.dashboardLayoutsByRole ?? {}),
          org_admin: { widgets, updatedAt },
        },
        dashboardLayouts: {
          ...(current.dashboardLayouts ?? {}),
          [template]: { widgets, updatedAt },
        },
      },
    },
  });

  const reloaded = await prisma.organization.findUnique({
    where: { id: org.id },
    select: { settings: true },
  });
  const settings = reloaded?.settings ?? {};
  const bag = settings.dashboardLayoutsByRole?.org_admin;
  const merged = mergeDashboardLayout(template, bag?.widgets);

  if (merged.source !== 'custom') {
    fail('source-custom', `got ${merged.source}`);
  } else {
    pass('source-custom');
  }

  if (merged.widgets.find((w) => w.id === 'alerts')?.visible !== false) {
    fail('alerts-hidden', 'alerts still visible after save');
  } else {
    pass('alerts-hidden-after-save');
  }

  const visibleCount = merged.widgets.filter((w) => w.visible).length;
  if (visibleCount !== defaults.widgets.length - 1) {
    fail(
      'visible-count',
      `expected ${defaults.widgets.length - 1}, got ${visibleCount}`,
    );
  } else {
    pass(`visible-count (${visibleCount})`);
  }

  await prisma.organization.update({
    where: { id: org.id },
    data: {
      settings: {
        ...current,
        dashboardLayoutsByRole: {
          org_admin: {
            widgets: defaults.widgets.map((w) =>
              w.id === 'footer-stats' ? { ...w, visible: false } : w,
            ),
            updatedAt,
          },
          ceo: {
            widgets: defaults.widgets.map((w) =>
              w.id === 'alerts' ? { ...w, visible: false } : w,
            ),
            updatedAt,
          },
        },
      },
    },
  });

  const split = await prisma.organization.findUnique({
    where: { id: org.id },
    select: { settings: true },
  });
  const byRole = split?.settings?.dashboardLayoutsByRole ?? {};
  const orgAdmin = mergeDashboardLayout(template, byRole.org_admin?.widgets);
  const ceo = mergeDashboardLayout(template, byRole.ceo?.widgets);

  if (
    orgAdmin.widgets.find((w) => w.id === 'footer-stats')?.visible === false &&
    orgAdmin.widgets.find((w) => w.id === 'alerts')?.visible !== false &&
    ceo.widgets.find((w) => w.id === 'alerts')?.visible === false &&
    ceo.widgets.find((w) => w.id === 'footer-stats')?.visible !== false
  ) {
    pass('org_admin-vs-ceo-separate-layouts');
  } else {
    fail('org_admin-vs-ceo-separate-layouts', 'role layouts leaked');
  }

  await prisma.organization.update({
    where: { id: org.id },
    data: { settings: previous ?? {} },
  });
  pass('settings-restored');
} catch (error) {
  fail('unexpected', error);
} finally {
  await prisma.$disconnect();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
