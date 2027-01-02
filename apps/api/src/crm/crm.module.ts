import { Module } from '@nestjs/common';

import { AccountingController } from './accounting.controller';
import { AccountingService } from './accounting.service';
import { AuthModule } from '../auth/auth.module';
import { BrandingController } from './branding.controller';
import { BrandingService } from './branding.service';
import { CompaniesController } from './companies.controller';
import { ContactsController } from './contacts.controller';
import { ContactsService } from './contacts.service';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { DashboardController } from './dashboard.controller';
import { DistrictSalesService } from './district-sales.service';
import { OrderStatusChartService } from './order-status-chart.service';
import { DashboardLayoutsController } from './dashboard-layouts.controller';
import { DashboardLayoutService } from './dashboard-layout.service';
import { DealsController, PipelineController } from './deals.controller';
import { InventoryAdvancedController } from './inventory-advanced.controller';
import { InventoryAdvancedService } from './inventory-advanced.service';
import { InventoryCatalogService } from './inventory-catalog.service';
import { InventoryOperationsController } from './inventory-operations.controller';
import { InventoryOperationsService } from './inventory-operations.service';
import { InventoryReportsController } from './inventory-reports.controller';
import { InventoryReportsService } from './inventory-reports.service';
import { InventoryUomService } from './inventory-uom.service';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { NotificationsController } from './notifications.controller';
import { PlatformBackupService } from './platform-backup.service';
import { PlatformHealthService } from './platform-health.service';
import { GlobalAlertsController } from './global-alerts.controller';
import { GlobalAlertsService } from './global-alerts.service';
import { StaffPresenceController } from './staff-presence.controller';
import { StaffPresenceService } from './staff-presence.service';
import { ObjectStorageService } from './object-storage.service';
import { OrgCategoriesController } from './org-categories.controller';
import { OrgCustomerStatusesController } from './org-customer-statuses.controller';
import { OrgCustomerPurchaseSegmentsController } from './org-customer-purchase-segments.controller';
import { OrgSettingsController } from './org-settings.controller';
import { OrgSettingsService } from './org-settings.service';
import { OrgOrderStatusesController } from './org-order-statuses.controller';
import { OrgOrderStatusesService } from './org-order-statuses.service';
import { OrgOrderQueuesController } from './org-order-queues.controller';
import { OrgOrderQueuesService } from './org-order-queues.service';
import { CouponsController } from './coupons.controller';
import { CouponsService } from './coupons.service';
import { FollowupsController } from './followups.controller';
import { FollowupsService } from './followups.service';
import { OrdersController } from './orders.controller';
import { OrderHoldWorkflowService } from './order-hold-workflow.service';
import { OrderPresenceService } from './order-presence.service';
import { OrderRealtimeService } from './order-realtime.service';
import { OrdersService } from './orders.service';
import { PathaoCourierController } from './pathao-courier.controller';
import { PathaoCourierService } from './pathao-courier.service';
import { PathaoSyncService } from './pathao-sync.service';
import { CarrybeeCourierController } from './carrybee-courier.controller';
import { CarrybeeCourierService } from './carrybee-courier.service';
import { CourierLiveTrackingService } from './courier-live-tracking.service';
import { CarrybeeSyncService } from './carrybee-sync.service';
import { BdCourierService } from './bdcourier.service';
import { CourierHubController } from './courier-hub.controller';
import { CourierHubService } from './courier-hub.service';
import { CourierIntegrationsController } from './courier-integrations.controller';
import { CourierIntegrationsService } from './courier-integrations.service';
import { CourierWebhookController } from './courier-webhook.controller';
import { CourierWebhookService } from './courier-webhook.service';
import { CourierPhoneHistoryController } from './courier-phone-history.controller';
import { CourierPhoneHistoryService } from './courier-phone-history.service';
import { NavBadgesController } from './nav-badges.controller';
import {
  SmsSettingsController,
  OrderSmsController,
  CustomerSmsController,
} from './sms.controller';
import { SmsService } from './sms.service';
import { SmsFollowupService } from './sms-followup.service';
import { ClickToCallController } from './click-to-call.controller';
import { ClickToCallService } from './click-to-call.service';
import { OrderActivityService } from './order-activity.service';
import { OrderPaymentsService } from './order-payments.service';
import { FailedOrdersService } from './failed-orders.service';
import { IncompleteOrdersService } from './incomplete-orders.service';
import { WooAutoSyncService } from './woo-auto-sync.service';
import { WebsiteIngestLogService } from './website-ingest-log.service';
import { ProductBrandsController } from './product-brands.controller';
import { ProductsController } from './products.controller';
import { RecycleBinController } from './recycle-bin.controller';
import { RbacController } from './rbac.controller';
import { RbacService } from './rbac.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { CampaignsController } from './campaigns.controller';
import { MetaAdsController } from './meta-ads.controller';
import { MetaAdsService } from './meta-ads.service';
import { TikTokAdsController } from './tiktok-ads.controller';
import { TikTokAdsService } from './tiktok-ads.service';
import { TikTokAdsSyncService } from './tiktok-ads-sync.service';
import { GoogleAdsController } from './google-ads.controller';
import { GoogleAdsService } from './google-ads.service';
import { GoogleAdsSyncService } from './google-ads-sync.service';
import { MetaCapiService } from './meta-capi.service';
import { MetaAdsSyncService } from './meta-ads-sync.service';
import { CampaignsService } from './campaigns.service';
import { AutomationsController } from './automations.controller';
import { AutomationsService } from './automations.service';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import {
  WebsiteIntegrationsController,
  WebsiteOrdersIngestController,
} from './website-orders.controller';
import { WebsiteIntegrationsService } from './website-integrations.service';
import { WebsiteOrdersIngestService } from './website-orders-ingest.service';
import { IncentiveController } from './incentive.controller';
import { IncentiveService } from './incentive.service';
import { SecurityBlocksController } from './security-blocks.controller';
import { SecurityBlocksService } from './security-blocks.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { LateSmsService } from './late-sms.service';
import { HrPeopleService } from './hr-people.service';
import { LeaveController } from './leave.controller';
import { LeaveKioskController } from './leave-kiosk.controller';
import { LeaveService } from './leave.service';
import { RosterController } from './roster.controller';
import { RosterService } from './roster.service';
import { PayrollController } from './payroll.controller';
import { PayrollService } from './payroll.service';
import { PayrollActivityService } from './payroll-activity.service';
import { PayrollLoanService } from './payroll-loan.service';
import { PayrollPayItemImportService } from './payroll-pay-item-import.service';
import { StaffProductPurchaseController } from './staff-product-purchase.controller';
import { StaffProductPurchaseService } from './staff-product-purchase.service';
import { EmployeeCareerService } from './employee-career.service';
import { EmployeeAssetService } from './employee-asset.service';
import { EmployeeSelfServiceController } from './employee-self-service.controller';
import { EmployeeSelfServiceService } from './employee-self-service.service';
import { ZktecoAdmsController } from './zkteco-adms.controller';
import { BizmationCustomerSyncService } from './bizmation-customer-sync.service';
import { BizmationImportController } from './bizmation-import.controller';
import { BizmationImportService } from './bizmation-import.service';

@Module({
  imports: [AuthModule],
  controllers: [
    DashboardController,
    DashboardLayoutsController,
    LeadsController,
    CustomersController,
    ContactsController,
    CompaniesController,
    DealsController,
    PipelineController,
    OrdersController,
    OrderSmsController,
    CustomerSmsController,
    PathaoCourierController,
    CarrybeeCourierController,
    CourierIntegrationsController,
    CourierWebhookController,
    CourierHubController,
    NavBadgesController,
    CourierPhoneHistoryController,
    SmsSettingsController,
    ClickToCallController,
    WebsiteIntegrationsController,
    WebsiteOrdersIngestController,
    SecurityBlocksController,
    CouponsController,
    FollowupsController,
    RbacController,
    BrandingController,
    OrgSettingsController,
    NotificationsController,
    GlobalAlertsController,
    StaffPresenceController,
    ProductBrandsController,
    OrgCategoriesController,
    OrgCustomerStatusesController,
    OrgCustomerPurchaseSegmentsController,
    OrgOrderStatusesController,
    OrgOrderQueuesController,
    ProductsController,
    InventoryOperationsController,
    InventoryReportsController,
    InventoryAdvancedController,
    RecycleBinController,
    AccountingController,
    ReportsController,
    TasksController,
    CampaignsController,
    MetaAdsController,
    TikTokAdsController,
    GoogleAdsController,
    AutomationsController,
    SupportController,
    BillingController,
    IncentiveController,
    AttendanceController,
    LeaveController,
    LeaveKioskController,
    RosterController,
    PayrollController,
    StaffProductPurchaseController,
    EmployeeSelfServiceController,
    ZktecoAdmsController,
    BizmationImportController,
  ],
  providers: [
    RbacService,
    BrandingService,
    OrgSettingsService,
    DashboardLayoutService,
    DistrictSalesService,
    OrderStatusChartService,
    LeadsService,
    CustomersService,
    ContactsService,
    FollowupsService,
    AccountingService,
    ReportsService,
    TasksService,
    CampaignsService,
    MetaAdsService,
    TikTokAdsService,
    TikTokAdsSyncService,
    GoogleAdsService,
    GoogleAdsSyncService,
    MetaCapiService,
    MetaAdsSyncService,
    AutomationsService,
    SupportService,
    BillingService,
    IncentiveService,
    LeaveService,
    RosterService,
    PayrollService,
    PayrollActivityService,
    PayrollLoanService,
    PayrollPayItemImportService,
    StaffProductPurchaseService,
    EmployeeCareerService,
    EmployeeAssetService,
    EmployeeSelfServiceService,
    AttendanceService,
    LateSmsService,
    HrPeopleService,
    OrdersService,
    OrderRealtimeService,
    OrderPresenceService,
    OrderHoldWorkflowService,
    PathaoCourierService,
    PathaoSyncService,
    CarrybeeCourierService,
    CourierLiveTrackingService,
    CarrybeeSyncService,
    CourierIntegrationsService,
    CourierWebhookService,
    BdCourierService,
    CourierHubService,
    CourierPhoneHistoryService,
    SmsService,
    ClickToCallService,
    OrderActivityService,
    SmsFollowupService,
    WebsiteIntegrationsService,
    WebsiteOrdersIngestService,
    SecurityBlocksService,
    OrderPaymentsService,
    FailedOrdersService,
    IncompleteOrdersService,
    WooAutoSyncService,
    WebsiteIngestLogService,
    BizmationImportService,
    BizmationCustomerSyncService,
    CouponsService,
    InventoryCatalogService,
    OrgOrderStatusesService,
    OrgOrderQueuesService,
    InventoryOperationsService,
    InventoryReportsService,
    InventoryAdvancedService,
    InventoryUomService,
    ObjectStorageService,
    PlatformBackupService,
    PlatformHealthService,
    GlobalAlertsService,
    StaffPresenceService,
  ],
  exports: [
    RbacService,
    BrandingService,
    InventoryCatalogService,
    InventoryUomService,
    ObjectStorageService,
    OrgOrderStatusesService,
    OrgOrderQueuesService,
    CustomersService,
    BillingService,
    HrPeopleService,
  ],
})
export class CrmModule {}
