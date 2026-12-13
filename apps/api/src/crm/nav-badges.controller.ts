import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { AccountingService } from './accounting.service';
import { AttendanceService } from './attendance.service';
import { EmployeeSelfServiceService } from './employee-self-service.service';
import { LeaveService } from './leave.service';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { CourierHubService } from './courier-hub.service';
import { FollowupsService } from './followups.service';
import { InventoryCatalogService } from './inventory-catalog.service';
import { InventoryOperationsService } from './inventory-operations.service';
import { SecurityBlocksService } from './security-blocks.service';
import { SupportService } from './support.service';
import { TasksService } from './tasks.service';

@ApiTags('CRM — Navigation')
@Controller('crm/nav')
export class NavBadgesController {
  constructor(
    private readonly courierHub: CourierHubService,
    private readonly followups: FollowupsService,
    private readonly tasks: TasksService,
    private readonly accounting: AccountingService,
    private readonly inventory: InventoryCatalogService,
    private readonly inventoryOps: InventoryOperationsService,
    private readonly support: SupportService,
    private readonly securityBlocks: SecurityBlocksService,
    private readonly attendance: AttendanceService,
    private readonly leave: LeaveService,
    private readonly selfService: EmployeeSelfServiceService,
    private readonly permissions: PermissionResolverService,
  ) {}

  private async profileRequestsCount(orgId: string, userId: string): Promise<number> {
    const perms = await this.permissions.resolveForUserId(userId);
    if (!perms.includes('attendance.manage') && !perms.includes('settings.manage')) {
      return 0;
    }
    return this.selfService.pendingCount(orgId);
  }

  @Get('badges')
  @RequirePermissions('orders.view', 'courier.view', 'courier.manage')
  @ApiOperation({ summary: 'Sidebar badge counts' })
  async badges(@CurrentUser() user: AuthUserPayload) {
    const orgId = user.organizationId;
    if (!orgId) {
      return {
        followups: 0,
        tasks: 0,
        receivables: 0,
        blocked: 0,
        courier: 0,
        support: 0,
        lowStock: 0,
        attendance: 0,
        corrections: 0,
        leave: 0,
        profileRequests: 0,
        purchaseApprovals: 0,
      };
    }

    const [
      followups,
      tasks,
      receivables,
      blocked,
      courier,
      support,
      lowStock,
      attendance,
      corrections,
      leave,
      profileRequests,
      purchaseApprovals,
    ] = await Promise.all([
      this.followups.todayDueCount(orgId).catch(() => 0),
      this.tasks.todayOpenCount(orgId).catch(() => 0),
      this.accounting.openReceivablesCount(orgId).catch(() => 0),
      this.securityBlocks.activeCount(orgId).catch(() => 0),
      this.courierHub.readyCount(orgId).catch(() => 0),
      this.support.openCount(orgId).catch(() => 0),
      this.inventory.lowStockCount(orgId).catch(() => 0),
      this.attendance.todayAlertBadgeCount(orgId).catch(() => 0),
      this.attendance.pendingCorrectionCount(orgId).catch(() => 0),
      this.leave.pendingCount(orgId, user.userId).catch(() => 0),
      this.profileRequestsCount(orgId, user.userId).catch(() => 0),
      this.inventoryOps.pendingPurchaseApprovalsCount(orgId).catch(() => 0),
    ]);

    return {
      followups,
      tasks,
      receivables,
      blocked,
      courier,
      support,
      lowStock,
      attendance,
      corrections,
      leave,
      profileRequests,
      purchaseApprovals,
    };
  }
}
