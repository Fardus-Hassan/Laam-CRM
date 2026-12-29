"use strict";
var MetaAdsSyncService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MetaAdsSyncService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const meta_ads_service_1 = require("./meta-ads.service");
const meta_capi_service_1 = require("./meta-capi.service");
const TICK_MS = 15 * 60 * 1000;
/** Pulls Meta insights for orgs that turned the connection on. Off under jest. */
let MetaAdsSyncService = MetaAdsSyncService_1 = class MetaAdsSyncService {
    constructor(meta, capi, prisma) {
        this.meta = meta;
        this.capi = capi;
        this.prisma = prisma;
        this.logger = new common_1.Logger(MetaAdsSyncService_1.name);
        this.timer = null;
        this.running = false;
        this.adsSync = true;
    }
    onModuleInit() {
        if (process.env['NODE_ENV'] === 'test')
            return;
        this.adsSync = process.env['LAAM_META_SYNC'] !== '0' && process.env['LAAM_META_SYNC'] !== 'false';
        this.timer = setInterval(() => void this.tick(), TICK_MS);
        this.timer.unref?.();
        setTimeout(() => void this.tick(), 60_000).unref?.();
        this.logger.log(this.adsSync ? 'Meta auto-sync every 3 hours' : 'Meta auto-sync disabled');
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    async tick() {
        if (this.running)
            return;
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return;
        this.running = true;
        try {
            if (this.adsSync)
                await this.meta.syncEnabledOrganizations();
        }
        catch (error) {
            this.logger.error(`Meta auto-sync tick failed: ${error instanceof Error ? error.message : error}`);
        }
        try {
            await this.capi.retryWaiting();
        }
        catch (error) {
            this.logger.error(`Meta CAPI retry failed: ${error instanceof Error ? error.message : error}`);
        }
        finally {
            this.running = false;
        }
    }
};
exports.MetaAdsSyncService = MetaAdsSyncService;
exports.MetaAdsSyncService = MetaAdsSyncService = MetaAdsSyncService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [meta_ads_service_1.MetaAdsService,
        meta_capi_service_1.MetaCapiService,
        prisma_service_1.PrismaService])
], MetaAdsSyncService);
