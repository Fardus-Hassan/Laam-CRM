"use strict";
var PrismaService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrismaService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const ROLE_CACHE_MS = 3_000;
let PrismaService = PrismaService_1 = class PrismaService extends client_1.PrismaClient {
    constructor() {
        super(...arguments);
        this.logger = new common_1.Logger(PrismaService_1.name);
        this.roleCheckedAt = 0;
        this.writable = false;
        this.roleInflight = null;
        this.lastLoggedWritable = null;
    }
    async onModuleInit() {
        await this.$connect();
    }
    async onModuleDestroy() {
        await this.$disconnect();
    }
    /**
     * False while this Postgres is a streaming replica (`pg_is_in_recovery`).
     * A failed check is also false, so a replica is never treated as the writer.
     */
    isWritable() {
        const now = Date.now();
        if (now - this.roleCheckedAt < ROLE_CACHE_MS)
            return Promise.resolve(this.writable);
        if (this.roleInflight)
            return this.roleInflight;
        this.roleInflight = this.readWritable().finally(() => {
            this.roleInflight = null;
        });
        return this.roleInflight;
    }
    async readWritable() {
        try {
            const rows = await this.$queryRaw `
        SELECT pg_is_in_recovery() AS recovering
      `;
            this.writable = rows[0]?.recovering !== true;
        }
        catch (error) {
            this.writable = false;
            this.logger.warn(`Database role check failed: ${error instanceof Error ? error.message : String(error)}`);
        }
        this.roleCheckedAt = Date.now();
        if (this.lastLoggedWritable !== this.writable) {
            this.logger.log(this.writable
                ? 'Database is writable — background jobs allowed'
                : 'Database is a replica — background jobs paused');
            this.lastLoggedWritable = this.writable;
        }
        return this.writable;
    }
};
exports.PrismaService = PrismaService;
exports.PrismaService = PrismaService = PrismaService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)()
], PrismaService);
