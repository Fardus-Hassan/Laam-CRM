"use strict";
var WooAutoSyncService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WooAutoSyncService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const incomplete_orders_service_1 = require("./incomplete-orders.service");
const website_integrations_service_1 = require("./website-integrations.service");
const woo_auto_sync_util_1 = require("./woo-auto-sync.util");
/**
 * Two-layer safety net for missed Woo webhooks. The webhook stays the primary
 * path. Every few minutes the API pulls only recent changes, newest first, so
 * a miss is retried for two hours. About once an hour it reconciles the last
 * 3 days, newest first, in case the short window or the page cap dropped one.
 *
 * Runs on the API process (not while someone has the page open). Multi-instance
 * safe: each store is claimed with `autoSyncLeaseUntil` before either pass.
 */
let WooAutoSyncService = WooAutoSyncService_1 = class WooAutoSyncService {
    constructor(prisma, websites, incomplete) {
        this.prisma = prisma;
        this.websites = websites;
        this.incomplete = incomplete;
        this.logger = new common_1.Logger(WooAutoSyncService_1.name);
        this.timer = null;
        this.running = false;
    }
    onModuleInit() {
        const config = (0, woo_auto_sync_util_1.wooAutoSyncConfig)();
        if (!config.enabled) {
            this.logger.log('Woo auto-sync disabled');
            return;
        }
        this.timer = setInterval(() => void this.tick(), woo_auto_sync_util_1.WOO_AUTO_SYNC_TICK_MS);
        if (typeof this.timer.unref === 'function')
            this.timer.unref();
        setTimeout(() => void this.tick(), 45_000).unref?.();
        this.logger.log(`Woo auto-sync every ${config.intervalMinutes} min (last 2 hours), reconcile last 3 days hourly`);
    }
    onModuleDestroy() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
    async tick() {
        if (this.running)
            return;
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return;
        this.running = true;
        try {
            const intervalMs = (0, woo_auto_sync_util_1.wooAutoSyncConfig)().intervalMinutes * 60_000;
            const targets = await this.websites.listAllWooSyncTargets();
            for (const target of targets) {
                try {
                    const reconciled = await this.runStore(target, {
                        kind: 'reconcile',
                        dueBefore: (0, woo_auto_sync_util_1.wooReconcileHourStart)(),
                        modifiedAfter: (0, woo_auto_sync_util_1.wooReconcileWindowStart)(),
                        maxPages: woo_auto_sync_util_1.WOO_AUTO_SYNC_MAX_PAGES,
                        backoffMs: intervalMs,
                    });
                    if (reconciled)
                        continue;
                    await this.runStore(target, {
                        kind: 'quick',
                        dueBefore: new Date(Date.now() - intervalMs + 5_000),
                        modifiedAfter: (0, woo_auto_sync_util_1.wooFastWindowStart)(),
                        maxPages: woo_auto_sync_util_1.WOO_FAST_SYNC_MAX_PAGES,
                        backoffMs: intervalMs,
                    });
                }
                catch (error) {
                    this.logger.error(`Woo auto-sync ${target.store.name} (${target.store.id}) crashed: ${errorText(error)}`);
                }
            }
        }
        catch (error) {
            this.logger.error(`Woo auto-sync tick failed: ${errorText(error)}`);
        }
        finally {
            this.running = false;
        }
    }
    /** Claims the store, pulls, then releases. Returns false when this pass was not due. */
    async runStore(target, pass) {
        const startedAt = new Date();
        const due = pass.kind === 'reconcile'
            ? [{ lastAutoSyncAt: null }, { lastAutoSyncAt: { lt: pass.dueBefore } }]
            : [{ lastAutoSyncAt: null }, { lastAutoSyncAt: { lte: pass.dueBefore } }];
        const claimed = await this.prisma.websiteStore.updateMany({
            where: {
                id: target.store.id,
                enabled: true,
                AND: [
                    { OR: [{ autoSyncLeaseUntil: null }, { autoSyncLeaseUntil: { lt: startedAt } }] },
                    { OR: due },
                ],
            },
            data: { autoSyncLeaseUntil: new Date(startedAt.getTime() + woo_auto_sync_util_1.WOO_AUTO_SYNC_LEASE_MS) },
        });
        if (!claimed.count)
            return false;
        const label = pass.kind === 'reconcile' ? 'Woo reconcile' : 'Woo auto-sync';
        const { summary } = await this.incomplete.syncStore(target, pass.modifiedAfter, {
            channel: 'auto_sync',
            order: 'desc',
            maxPages: pass.maxPages,
        });
        if (summary.error) {
            await this.prisma.websiteStore.update({
                where: { id: target.store.id },
                data: {
                    autoSyncLeaseUntil: new Date(Date.now() + pass.backoffMs),
                    lastAutoSyncError: summary.error.slice(0, 500),
                },
            });
            this.logger.warn(`${label} ${target.store.name}: ${summary.error}`);
            return true;
        }
        if (summary.truncated) {
            this.logger.warn(`${label} ${target.store.name}: page cap hit — newer orders were kept; the hourly 3-day check covers the rest`);
        }
        await this.prisma.websiteStore.update({
            where: { id: target.store.id },
            data: {
                autoSyncLeaseUntil: null,
                lastAutoSyncAt: startedAt,
                lastAutoSyncError: null,
            },
        });
        if (summary.created || summary.failed || pass.kind === 'reconcile') {
            this.logger.log(`${label} ${target.store.name}: ${summary.fetched} checked, ${summary.created} recovered (missed webhook), ${summary.updated} updated, ${summary.failed} failed`);
        }
        return true;
    }
};
exports.WooAutoSyncService = WooAutoSyncService;
exports.WooAutoSyncService = WooAutoSyncService = WooAutoSyncService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        website_integrations_service_1.WebsiteIntegrationsService,
        incomplete_orders_service_1.IncompleteOrdersService])
], WooAutoSyncService);
function errorText(error) {
    return error instanceof Error ? error.message : String(error);
}
