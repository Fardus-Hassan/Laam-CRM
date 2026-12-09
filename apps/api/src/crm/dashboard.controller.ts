import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { getMockDashboardForRole } from './data/dashboard-mocks';
import { DistrictSalesService } from './district-sales.service';
import { IncentiveService } from './incentive.service';
import { OrderStatusChartService } from './order-status-chart.service';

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
    breakdown: [] as Array<{ id: string; label: string; amount: number }>,
    nextPayoutDate: '',
    history: [] as Array<{
      id: string;
      date: string;
      description: string;
      type: string;
      amount: number;
    }>,
  };
}

@ApiTags('CRM — Dashboard')
@Controller('crm/dashboard')
export class DashboardController {
  constructor(
    private readonly incentive: IncentiveService,
    private readonly districtSales: DistrictSalesService,
    private readonly orderStatusChart: OrderStatusChartService,
    private readonly permissions: PermissionResolverService,
  ) {}

  @Get('district-sales')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Order count and amount by Bangladesh district' })
  getDistrictSales(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    return this.districtSales.get(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      { timeFrom, timeTo },
    );
  }

  @Get('order-status')
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'Order counts by current status for a created-at range',
  })
  async getOrderStatus(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.get(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-source')
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'Order counts by source for a created-at range',
  })
  async getOrderSource(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getBySource(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-trend')
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'Orders created per day or week in a date range',
  })
  async getOrderTrend(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getTrend(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-courier')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Order counts by courier' })
  async getOrderCourier(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getByCourier(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-payment')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Order counts by payment status' })
  async getOrderPayment(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getByPayment(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-agent')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Order counts by assigned agent' })
  async getOrderAgent(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getByAgent(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-outcome')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Cancelled vs returned vs other orders' })
  async getOrderOutcome(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getOutcome(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-aging')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Open orders idle by last update' })
  async getOrderAging(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getAging(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-products')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Top products by quantity in the date range' })
  async getOrderProducts(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getTopProducts(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-unbooked')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Unbooked open orders by last update age' })
  async getOrderUnbooked(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getUnbookedAging(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-cod')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'COD amount not yet marked paid' })
  async getOrderCod(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getCodOutstanding(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-repeat')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'New vs repeat customers in the date range' })
  async getOrderRepeat(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getRepeatMix(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-courier-outcome')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Delivered vs returned by booked courier' })
  async getOrderCourierOutcome(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getCourierOutcome(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-book-fail')
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'Orders whose last courier book/submit still failed',
  })
  async getOrderBookFail(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getBookFail(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-unassigned')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Orders with no assigned agent' })
  async getOrderUnassigned(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getUnassigned(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('order-hold')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Hold / hold follow-up / courier hold counts' })
  async getOrderHold(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getHold(
      user.organizationId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('agent-me')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Signed-in agent today vs yesterday (own orders)' })
  async getAgentMe(
    @CurrentUser() user: AuthUserPayload,
    @Query('websiteStoreIds') websiteStoreIds?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getAgentMe(
      user.organizationId,
      user.userId,
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      { allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined },
    );
  }

  @Get('agent-compare')
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'Signed-in agent orders vs the previous equal-length period',
  })
  async getAgentCompare(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getAgentCompare(
      user.organizationId,
      user.userId,
      from ?? '',
      to ?? '',
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('agent-team-rank')
  @RequirePermissions('dashboard.view', 'incentive.view')
  @ApiOperation({
    summary:
      'CRM team ranked by KPI payable / incentive for the current month (same as My KPI). Optional teamId for managers / multi-team leaders.',
  })
  async getAgentTeamRank(
    @CurrentUser() user: AuthUserPayload,
    @Query('yearMonth') yearMonth?: string,
    @Query('teamId') teamId?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const perms = await this.permissions.resolveForUserId(user.userId);
    const allowAnyTeam = perms.includes('incentive.manage');
    return this.incentive.teamKpiRank(
      user.organizationId,
      { userId: user.userId, name: user.name },
      { yearMonth, teamId, allowAnyTeam },
    );
  }

  @Get('agent-kpi')
  @RequirePermissions('dashboard.view', 'incentive.view')
  @ApiOperation({ summary: 'Signed-in agent KPI and incentive slab progress' })
  async getAgentKpi(@CurrentUser() user: AuthUserPayload) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    return this.incentive.myKpi(user.organizationId, {
      userId: user.userId,
      name: user.name,
    });
  }

  @Get('team-kpi-performance')
  @RequirePermissions('dashboard.view', 'incentive.view')
  @ApiOperation({
    summary:
      'Team date-wise KPI Actions + month incentive totals (management team picker)',
  })
  async getTeamKpiPerformance(
    @CurrentUser() user: AuthUserPayload,
    @Query('yearMonth') yearMonth?: string,
    @Query('teamId') teamId?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const perms = await this.permissions.resolveForUserId(user.userId);
    const allowAnyTeam = perms.includes('incentive.manage');
    return this.incentive.teamKpiPerformance(
      user.organizationId,
      { userId: user.userId, name: user.name },
      { yearMonth, teamId, allowAnyTeam },
    );
  }

  @Get('pending-aging')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Open pending/confirm orders by idle time' })
  async getPendingAging(
    @CurrentUser() user: AuthUserPayload,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getPendingAging(
      user.organizationId,
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('hold-leftover')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Hold orders whose callback is overdue 1+ day' })
  async getHoldLeftover(
    @CurrentUser() user: AuthUserPayload,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getHoldLeftover(
      user.organizationId,
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('book-fail-retry')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Still-unbooked courier submit failures to retry' })
  async getBookFailRetry(
    @CurrentUser() user: AuthUserPayload,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getBookFailRetry(
      user.organizationId,
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('today-outcome')
  @RequirePermissions('dashboard.view')
  @ApiOperation({ summary: 'Today confirm / cancel / hold counts' })
  async getTodayOutcome(
    @CurrentUser() user: AuthUserPayload,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getTodayOutcome(
      user.organizationId,
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('next-calls')
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'Next callbacks to make now — overdue first, then due today',
  })
  async getNextCalls(
    @CurrentUser() user: AuthUserPayload,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getNextCalls(
      user.organizationId,
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get('followups-due')
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'Open follow-ups due now (today or overdue), scoped to websites',
  })
  async getFollowupsDue(
    @CurrentUser() user: AuthUserPayload,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    if (!user.organizationId) {
      throw new BadRequestException('Organization context required');
    }
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.orderStatusChart.getFollowupsDue(
      user.organizationId,
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      {
        visibleToUserId: acl.assignedOnly ? user.userId : undefined,
        allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        timeFrom,
        timeTo,
      },
    );
  }

  @Get()
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary:
      'Role-scoped dashboard payload (live incentive overlay for agent/TL)',
  })
  async get(
    @CurrentUser() user: AuthUserPayload,
    @Query('role') role = 'org_admin',
  ) {
    const payload = getMockDashboardForRole(role) as Record<string, unknown>;
    if (!user.organizationId) return payload;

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
        new Promise<ReturnType<typeof emptyIncentiveOverlay>>((resolve) => {
          setTimeout(() => resolve(emptyIncentiveOverlay()), 2500);
        }),
      ]);
    } catch {
      // Honest empty — never keep mock finance numbers / never hang the page.
    }

    if (payload.incentive && typeof payload.incentive === 'object') {
      (payload.incentive as { data: unknown }).data = {
        totalEarned: summary.totalEarned,
        periodLabel: summary.periodLabel,
        breakdown: summary.breakdown,
        nextPayoutDate: summary.nextPayoutDate,
      };
    }
    if (payload.incentiveHistory && typeof payload.incentiveHistory === 'object') {
      (payload.incentiveHistory as { rows: unknown }).rows = summary.history;
    }
    return payload;
  }
}
