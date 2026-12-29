"use strict";
var OrderHoldWorkflowService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrderHoldWorkflowService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const org_order_statuses_service_1 = require("./org-order-statuses.service");
const orders_service_1 = require("./orders.service");
const order_hold_workflow_util_1 = require("./order-hold-workflow.util");
const SYSTEM_ACTOR = { name: 'Hold workflow' };
let OrderHoldWorkflowService = OrderHoldWorkflowService_1 = class OrderHoldWorkflowService {
    constructor(prisma, orders, orgOrderStatuses) {
        this.prisma = prisma;
        this.orders = orders;
        this.orgOrderStatuses = orgOrderStatuses;
        this.logger = new common_1.Logger(OrderHoldWorkflowService_1.name);
        this.scanTimer = null;
        this.lastEodYmd = null;
        this.running = false;
    }
    onModuleInit() {
        this.scanTimer = setInterval(() => {
            void this.runScheduledTransitions();
        }, order_hold_workflow_util_1.HOLD_SCAN_MS);
        if (typeof this.scanTimer.unref === 'function')
            this.scanTimer.unref();
        setTimeout(() => void this.runScheduledTransitions(), 60_000).unref?.();
    }
    onModuleDestroy() {
        if (this.scanTimer) {
            clearInterval(this.scanTimer);
            this.scanTimer = null;
        }
    }
    /**
     * Same path as the background scanner.
     * One process at a time (`running`). Status changes are idempotent, so a
     * second API replica repeating a tick is safe. A long interactive transaction
     * used to sit open while each order was updated and then Prisma reported
     * "Transaction not found".
     */
    async runScheduledTransitions() {
        if (this.running) {
            return { promoted: 0, reverted: 0 };
        }
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma))) {
            return { promoted: 0, reverted: 0 };
        }
        this.running = true;
        try {
            const promoted = await this.promoteDueHoldOrders();
            let reverted = 0;
            const now = new Date();
            if ((0, order_hold_workflow_util_1.shouldRunEodRevert)(now, this.lastEodYmd)) {
                const ymd = (0, order_hold_workflow_util_1.dhakaYmd)(now);
                reverted = await this.revertUnresolvedHoldFollowup(ymd);
                this.lastEodYmd = ymd;
            }
            return { promoted, reverted };
        }
        catch (err) {
            this.logger.error(`Hold workflow tick failed: ${err instanceof Error ? err.message : String(err)}`);
            return { promoted: 0, reverted: 0 };
        }
        finally {
            this.running = false;
        }
    }
    /**
     * Due date reached: Hold → Hold Followup (call center queue for today).
     *
     * Start from Hold orders (usually small), then match due follow-ups in
     * chunks. Loading every open follow-up first blew past Postgres' 32767 bind
     * limit when tens of thousands of orphan rows existed.
     */
    async promoteDueHoldOrders() {
        const todayYmd = (0, order_hold_workflow_util_1.dhakaYmd)();
        const dueOnOrBefore = (0, order_hold_workflow_util_1.utcDateOnlyFromYmd)(todayYmd);
        let promoted = 0;
        try {
            const holdOrders = await this.prisma.order.findMany({
                where: {
                    status: 'hold',
                    deletedAt: null,
                },
                select: { id: true, organizationId: true, orderNumber: true },
            });
            if (holdOrders.length === 0)
                return 0;
            const holdIds = holdOrders.map((order) => order.id);
            const dueOrderIds = new Set();
            for (const chunk of (0, order_hold_workflow_util_1.chunkArray)(holdIds, order_hold_workflow_util_1.HOLD_IN_CHUNK)) {
                const dueRows = await this.prisma.followup.findMany({
                    where: {
                        orderId: { in: chunk },
                        skipped: false,
                        followupStatus: { notIn: ['done', 'converted'] },
                        scheduleDate: { lte: dueOnOrBefore },
                    },
                    select: { orderId: true },
                });
                for (const row of dueRows) {
                    if (row.orderId)
                        dueOrderIds.add(row.orderId);
                }
            }
            if (dueOrderIds.size === 0)
                return 0;
            const dueHoldOrders = holdOrders.filter((order) => dueOrderIds.has(order.id));
            const orgIds = [
                ...new Set(dueHoldOrders.map((order) => order.organizationId)),
            ];
            for (const organizationId of orgIds) {
                await this.orgOrderStatuses.ensureSeeded(organizationId);
            }
            for (const order of dueHoldOrders) {
                try {
                    await this.orders.updateStatus(order.organizationId, order.id, 'hold_followup', SYSTEM_ACTOR);
                    promoted += 1;
                }
                catch (err) {
                    this.logger.warn(`Hold → Hold Followup skipped for ${order.orderNumber}: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        }
        catch (err) {
            this.logger.error(`Hold promotion scan failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        if (promoted > 0) {
            this.logger.log(`Promoted ${promoted} order(s) from Hold to Hold Followup`);
        }
        return promoted;
    }
    /**
     * Day end: unresolved Hold Followup → Hold with follow-up rescheduled for tomorrow.
     */
    async revertUnresolvedHoldFollowup(todayYmd) {
        const tomorrowYmd = (0, order_hold_workflow_util_1.addDaysToYmd)(todayYmd, 1);
        let reverted = 0;
        try {
            const stale = await this.prisma.order.findMany({
                where: {
                    status: 'hold_followup',
                    deletedAt: null,
                },
                select: { id: true, organizationId: true, orderNumber: true },
            });
            const orgIds = [...new Set(stale.map((order) => order.organizationId))];
            for (const organizationId of orgIds) {
                await this.orgOrderStatuses.ensureSeeded(organizationId);
            }
            for (const order of stale) {
                try {
                    await this.orders.updateStatus(order.organizationId, order.id, 'hold', SYSTEM_ACTOR, { followUpDate: tomorrowYmd });
                    reverted += 1;
                }
                catch (err) {
                    this.logger.warn(`Hold Followup → Hold skipped for ${order.orderNumber}: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        }
        catch (err) {
            this.logger.error(`Hold Followup revert scan failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        if (reverted > 0) {
            this.logger.log(`Reverted ${reverted} unresolved Hold Followup order(s) to Hold (due ${tomorrowYmd})`);
        }
        return reverted;
    }
};
exports.OrderHoldWorkflowService = OrderHoldWorkflowService;
exports.OrderHoldWorkflowService = OrderHoldWorkflowService = OrderHoldWorkflowService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        orders_service_1.OrdersService,
        org_order_statuses_service_1.OrgOrderStatusesService])
], OrderHoldWorkflowService);
