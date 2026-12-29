import { type AuthUserPayload } from '../common/decorators';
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
export declare class NavBadgesController {
    private readonly courierHub;
    private readonly followups;
    private readonly tasks;
    private readonly accounting;
    private readonly inventory;
    private readonly inventoryOps;
    private readonly support;
    private readonly securityBlocks;
    private readonly attendance;
    private readonly leave;
    private readonly selfService;
    private readonly permissions;
    constructor(courierHub: CourierHubService, followups: FollowupsService, tasks: TasksService, accounting: AccountingService, inventory: InventoryCatalogService, inventoryOps: InventoryOperationsService, support: SupportService, securityBlocks: SecurityBlocksService, attendance: AttendanceService, leave: LeaveService, selfService: EmployeeSelfServiceService, permissions: PermissionResolverService);
    private profileRequestsCount;
    badges(user: AuthUserPayload): Promise<{
        followups: number;
        tasks: number;
        receivables: number;
        blocked: number;
        courier: number;
        support: number;
        lowStock: number;
        attendance: number;
        corrections: number;
        leave: number;
        profileRequests: number;
        purchaseApprovals: number;
    }>;
}
//# sourceMappingURL=nav-badges.controller.d.ts.map