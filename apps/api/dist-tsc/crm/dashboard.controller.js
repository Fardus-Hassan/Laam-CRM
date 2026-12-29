"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DashboardController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const decorators_1 = require("../common/decorators");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const dashboard_mocks_1 = require("./data/dashboard-mocks");
const district_sales_service_1 = require("./district-sales.service");
const incentive_service_1 = require("./incentive.service");
const order_status_chart_service_1 = require("./order-status-chart.service");
const LIVE_INCENTIVE_ROLES = new Set([
    'agent',
    'sales_rep',
    'team_leader',
    'teamleader',
]);
function emptyIncentiveOverlay() {
    const now = new Date();
    const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    return {
        totalEarned: 0,
        periodLabel: ym,
        breakdown: [],
        nextPayoutDate: '',
        history: [],
    };
}
let DashboardController = class DashboardController {
    constructor(incentive, districtSales, orderStatusChart, permissions) {
        this.incentive = incentive;
        this.districtSales = districtSales;
        this.orderStatusChart = orderStatusChart;
        this.permissions = permissions;
    }
    getDistrictSales(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        return this.districtSales.get(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), { timeFrom, timeTo });
    }
    async getOrderStatus(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.get(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderSource(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getBySource(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderTrend(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getTrend(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderCourier(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getByCourier(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderPayment(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getByPayment(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderAgent(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getByAgent(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderOutcome(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getOutcome(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderAging(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getAging(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderProducts(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getTopProducts(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderUnbooked(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getUnbookedAging(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderCod(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getCodOutstanding(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderRepeat(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getRepeatMix(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderCourierOutcome(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getCourierOutcome(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderBookFail(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getBookFail(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderUnassigned(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getUnassigned(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getOrderHold(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getHold(user.organizationId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getAgentMe(user, websiteStoreIds) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getAgentMe(user.organizationId, user.userId, (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), { allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined });
    }
    async getAgentCompare(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getAgentCompare(user.organizationId, user.userId, from ?? '', to ?? '', (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getAgentTeamRank(user, yearMonth, teamId) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const perms = await this.permissions.resolveForUserId(user.userId);
        const allowAnyTeam = perms.includes('incentive.manage');
        return this.incentive.teamKpiRank(user.organizationId, { userId: user.userId, name: user.name }, { yearMonth, teamId, allowAnyTeam });
    }
    async getAgentKpi(user) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        return this.incentive.myKpi(user.organizationId, {
            userId: user.userId,
            name: user.name,
        });
    }
    async getTeamKpiPerformance(user, yearMonth, teamId) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const perms = await this.permissions.resolveForUserId(user.userId);
        const allowAnyTeam = perms.includes('incentive.manage');
        return this.incentive.teamKpiPerformance(user.organizationId, { userId: user.userId, name: user.name }, { yearMonth, teamId, allowAnyTeam });
    }
    async getPendingAging(user, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getPendingAging(user.organizationId, (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getHoldLeftover(user, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getHoldLeftover(user.organizationId, (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getBookFailRetry(user, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getBookFailRetry(user.organizationId, (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getTodayOutcome(user, websiteStoreIds, timeFrom, timeTo) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getTodayOutcome(user.organizationId, (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
            timeFrom,
            timeTo,
        });
    }
    async getNextCalls(user, websiteStoreIds) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getNextCalls(user.organizationId, (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        });
    }
    async getFollowupsDue(user, websiteStoreIds) {
        if (!user.organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.orderStatusChart.getFollowupsDue(user.organizationId, (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean), {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        });
    }
    async get(user, role = 'org_admin') {
        const payload = (0, dashboard_mocks_1.getMockDashboardForRole)(role);
        if (!user.organizationId)
            return payload;
        const roleKey = role.toLowerCase();
        if (!LIVE_INCENTIVE_ROLES.has(roleKey)) {
            return payload;
        }
        let summary = emptyIncentiveOverlay();
        try {
            summary = await Promise.race([
                this.incentive.mySummary(user.organizationId, {
                    userId: user.userId,
                    name: user.name,
                }),
                new Promise((resolve) => {
                    setTimeout(() => resolve(emptyIncentiveOverlay()), 2500);
                }),
            ]);
        }
        catch {
            // Honest empty — never keep mock finance numbers / never hang the page.
        }
        if (payload.incentive && typeof payload.incentive === 'object') {
            payload.incentive.data = {
                totalEarned: summary.totalEarned,
                periodLabel: summary.periodLabel,
                breakdown: summary.breakdown,
                nextPayoutDate: summary.nextPayoutDate,
            };
        }
        if (payload.incentiveHistory && typeof payload.incentiveHistory === 'object') {
            payload.incentiveHistory.rows = summary.history;
        }
        return payload;
    }
};
exports.DashboardController = DashboardController;
tslib_1.__decorate([
    (0, common_1.Get)('district-sales'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Order count and amount by Bangladesh district' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], DashboardController.prototype, "getDistrictSales", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-status'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Order counts by current status for a created-at range',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderStatus", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-source'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Order counts by source for a created-at range',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderSource", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-trend'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Orders created per day or week in a date range',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderTrend", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-courier'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Order counts by courier' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderCourier", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-payment'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Order counts by payment status' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderPayment", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-agent'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Order counts by assigned agent' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderAgent", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-outcome'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Cancelled vs returned vs other orders' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderOutcome", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-aging'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Open orders idle by last update' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderAging", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-products'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Top products by quantity in the date range' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderProducts", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-unbooked'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Unbooked open orders by last update age' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderUnbooked", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-cod'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'COD amount not yet marked paid' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderCod", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-repeat'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'New vs repeat customers in the date range' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderRepeat", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-courier-outcome'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Delivered vs returned by booked courier' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderCourierOutcome", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-book-fail'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Orders whose last courier book/submit still failed',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderBookFail", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-unassigned'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Orders with no assigned agent' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderUnassigned", null);
tslib_1.__decorate([
    (0, common_1.Get)('order-hold'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Hold / hold follow-up / courier hold counts' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getOrderHold", null);
tslib_1.__decorate([
    (0, common_1.Get)('agent-me'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Signed-in agent today vs yesterday (own orders)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getAgentMe", null);
tslib_1.__decorate([
    (0, common_1.Get)('agent-compare'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Signed-in agent orders vs the previous equal-length period',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getAgentCompare", null);
tslib_1.__decorate([
    (0, common_1.Get)('agent-team-rank'),
    (0, decorators_1.RequirePermissions)('dashboard.view', 'incentive.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'CRM team ranked by KPI payable / incentive for the current month (same as My KPI). Optional teamId for managers / multi-team leaders.',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Query)('teamId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getAgentTeamRank", null);
tslib_1.__decorate([
    (0, common_1.Get)('agent-kpi'),
    (0, decorators_1.RequirePermissions)('dashboard.view', 'incentive.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Signed-in agent KPI and incentive slab progress' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getAgentKpi", null);
tslib_1.__decorate([
    (0, common_1.Get)('team-kpi-performance'),
    (0, decorators_1.RequirePermissions)('dashboard.view', 'incentive.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Team date-wise KPI Actions + month incentive totals (management team picker)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Query)('teamId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getTeamKpiPerformance", null);
tslib_1.__decorate([
    (0, common_1.Get)('pending-aging'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Open pending/confirm orders by idle time' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(2, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(3, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getPendingAging", null);
tslib_1.__decorate([
    (0, common_1.Get)('hold-leftover'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Hold orders whose callback is overdue 1+ day' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(2, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(3, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getHoldLeftover", null);
tslib_1.__decorate([
    (0, common_1.Get)('book-fail-retry'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Still-unbooked courier submit failures to retry' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(2, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(3, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getBookFailRetry", null);
tslib_1.__decorate([
    (0, common_1.Get)('today-outcome'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Today confirm / cancel / hold counts' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(2, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(3, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getTodayOutcome", null);
tslib_1.__decorate([
    (0, common_1.Get)('next-calls'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Next callbacks to make now — overdue first, then due today',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getNextCalls", null);
tslib_1.__decorate([
    (0, common_1.Get)('followups-due'),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Open follow-ups due now (today or overdue), scoped to websites',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "getFollowupsDue", null);
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('dashboard.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Role-scoped dashboard payload (live incentive overlay for agent/TL)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('role')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], DashboardController.prototype, "get", null);
exports.DashboardController = DashboardController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Dashboard'),
    (0, common_1.Controller)('crm/dashboard'),
    tslib_1.__metadata("design:paramtypes", [incentive_service_1.IncentiveService,
        district_sales_service_1.DistrictSalesService,
        order_status_chart_service_1.OrderStatusChartService,
        permission_resolver_service_1.PermissionResolverService])
], DashboardController);
