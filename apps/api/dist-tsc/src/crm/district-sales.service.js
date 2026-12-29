"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DistrictSalesService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const zoned_date_range_1 = require("../common/zoned-date-range");
const prisma_service_1 = require("../prisma/prisma.service");
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
let DistrictSalesService = class DistrictSalesService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async get(organizationId, from, to, websiteStoreIds = [], clock) {
        if (!ISO_DATE.test(from) || !ISO_DATE.test(to) || from > to) {
            throw new common_1.BadRequestException('Choose a valid date range');
        }
        const start = new Date(`${from}T00:00:00+06:00`);
        const end = new Date(`${to}T23:59:59.999+06:00`);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
            throw new common_1.BadRequestException('Choose a valid date range');
        }
        const storeIds = websiteStoreIds
            .map((id) => id.trim())
            .filter(Boolean)
            .slice(0, 50);
        let createdAt = { gte: start, lte: end };
        let hourWindows;
        if (clock?.timeFrom && clock.timeTo) {
            try {
                const windows = (0, zoned_date_range_1.dailyClockWindows)(from, to, clock.timeFrom, clock.timeTo);
                createdAt = undefined;
                hourWindows = { OR: windows.map((window) => ({ createdAt: window })) };
            }
            catch (error) {
                throw new common_1.BadRequestException(error instanceof Error ? error.message : 'Choose a valid hourly range');
            }
        }
        const where = {
            organizationId,
            deletedAt: null,
            status: { notIn: [types_1.INCOMPLETE_ORDER_STATUS, 'cancelled'] },
            ...(createdAt ? { createdAt } : {}),
            ...(hourWindows ? { AND: [hourWindows] } : {}),
        };
        if (storeIds.length)
            where.websiteStoreId = { in: storeIds };
        const orders = await this.prisma.order.findMany({
            where,
            select: {
                amount: true,
                district: true,
                shippingArea: true,
                shippingAddress: true,
                pathaoCity: true,
            },
        });
        const names = (0, types_1.listDistrictOptions)().map((option) => option.value);
        const buckets = new Map(names.map((name) => [name, { orders: 0, amount: 0 }]));
        let unassignedOrders = 0;
        let unassignedAmount = 0;
        for (const order of orders) {
            const text = [
                order.district,
                order.shippingArea,
                order.shippingAddress,
                order.pathaoCity,
            ]
                .filter(Boolean)
                .join(' ');
            const hit = (0, types_1.matchAddressLocation)(text);
            const amount = Number(order.amount ?? 0);
            const bucket = hit ? buckets.get(hit.district) : undefined;
            if (!bucket) {
                unassignedOrders += 1;
                unassignedAmount += amount;
                continue;
            }
            bucket.orders += 1;
            bucket.amount += amount;
        }
        const districts = names.map((name) => {
            const bucket = buckets.get(name);
            return {
                name,
                orders: bucket.orders,
                amount: Math.round(bucket.amount),
            };
        });
        return {
            from,
            to,
            totals: {
                orders: orders.length,
                amount: Math.round(orders.reduce((sum, order) => sum + Number(order.amount ?? 0), 0)),
            },
            unassigned: {
                orders: unassignedOrders,
                amount: Math.round(unassignedAmount),
            },
            districts,
        };
    }
};
exports.DistrictSalesService = DistrictSalesService;
exports.DistrictSalesService = DistrictSalesService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DistrictSalesService);
