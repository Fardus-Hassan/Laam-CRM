"use strict";
var TikTokAdsSyncService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.TikTokAdsSyncService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const tiktok_ads_service_1 = require("./tiktok-ads.service");
const TICK_MS = 15 * 60 * 1000;
/** Pulls TikTok insights for orgs that turned the connection on. Off under jest. */
let TikTokAdsSyncService = TikTokAdsSyncService_1 = class TikTokAdsSyncService {
    constructor(tiktok, prisma) {
        this.tiktok = tiktok;
        this.prisma = prisma;
        this.logger = new common_1.Logger(TikTokAdsSyncService_1.name);
        this.timer = null;
        this.running = false;
    }
    onModuleInit() {
        if (process.env['NODE_ENV'] === 'test')
            return;
        if (process.env['LAAM_TIKTOK_SYNC'] === '0' || process.env['LAAM_TIKTOK_SYNC'] === 'false') {
            this.logger.log('TikTok auto-sync disabled');
            return;
        }
        this.timer = setInterval(() => void this.tick(), TICK_MS);
        this.timer.unref?.();
        setTimeout(() => void this.tick(), 90_000).unref?.();
        this.logger.log('TikTok auto-sync every 3 hours');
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
            await this.tiktok.syncEnabledOrganizations();
        }
        catch (error) {
            this.logger.error(`TikTok auto-sync tick failed: ${error instanceof Error ? error.message : error}`);
        }
        finally {
            this.running = false;
        }
    }
};
exports.TikTokAdsSyncService = TikTokAdsSyncService;
exports.TikTokAdsSyncService = TikTokAdsSyncService = TikTokAdsSyncService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [tiktok_ads_service_1.TikTokAdsService,
        prisma_service_1.PrismaService])
], TikTokAdsSyncService);
