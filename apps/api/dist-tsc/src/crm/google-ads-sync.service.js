"use strict";
var GoogleAdsSyncService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleAdsSyncService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const google_ads_service_1 = require("./google-ads.service");
const TICK_MS = 15 * 60 * 1000;
/** Pulls Google insights for orgs that turned the connection on. Off under jest. */
let GoogleAdsSyncService = GoogleAdsSyncService_1 = class GoogleAdsSyncService {
    constructor(google, prisma) {
        this.google = google;
        this.prisma = prisma;
        this.logger = new common_1.Logger(GoogleAdsSyncService_1.name);
        this.timer = null;
        this.running = false;
    }
    onModuleInit() {
        if (process.env['NODE_ENV'] === 'test')
            return;
        if (process.env['LAAM_TIKTOK_SYNC'] === '0' || process.env['LAAM_TIKTOK_SYNC'] === 'false') {
            this.logger.log('Google auto-sync disabled');
            return;
        }
        this.timer = setInterval(() => void this.tick(), TICK_MS);
        this.timer.unref?.();
        setTimeout(() => void this.tick(), 90_000).unref?.();
        this.logger.log('Google auto-sync every 3 hours');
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
            await this.google.syncEnabledOrganizations();
        }
        catch (error) {
            this.logger.error(`Google auto-sync tick failed: ${error instanceof Error ? error.message : error}`);
        }
        finally {
            this.running = false;
        }
    }
};
exports.GoogleAdsSyncService = GoogleAdsSyncService;
exports.GoogleAdsSyncService = GoogleAdsSyncService = GoogleAdsSyncService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [google_ads_service_1.GoogleAdsService,
        prisma_service_1.PrismaService])
], GoogleAdsSyncService);
