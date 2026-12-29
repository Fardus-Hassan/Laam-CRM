"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CrmModule = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const accounting_controller_1 = require("./accounting.controller");
const accounting_service_1 = require("./accounting.service");
const auth_module_1 = require("../auth/auth.module");
const branding_controller_1 = require("./branding.controller");
const branding_service_1 = require("./branding.service");
const companies_controller_1 = require("./companies.controller");
const contacts_controller_1 = require("./contacts.controller");
const contacts_service_1 = require("./contacts.service");
const customers_controller_1 = require("./customers.controller");
const customers_service_1 = require("./customers.service");
const dashboard_controller_1 = require("./dashboard.controller");
const district_sales_service_1 = require("./district-sales.service");
const order_status_chart_service_1 = require("./order-status-chart.service");
const dashboard_layouts_controller_1 = require("./dashboard-layouts.controller");
const dashboard_layout_service_1 = require("./dashboard-layout.service");
const deals_controller_1 = require("./deals.controller");
const inventory_advanced_controller_1 = require("./inventory-advanced.controller");
const inventory_advanced_service_1 = require("./inventory-advanced.service");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const inventory_operations_controller_1 = require("./inventory-operations.controller");
const inventory_operations_service_1 = require("./inventory-operations.service");
const inventory_reports_controller_1 = require("./inventory-reports.controller");
const inventory_reports_service_1 = require("./inventory-reports.service");
const inventory_uom_service_1 = require("./inventory-uom.service");
const leads_controller_1 = require("./leads.controller");
const leads_service_1 = require("./leads.service");
const notifications_controller_1 = require("./notifications.controller");
const global_alerts_controller_1 = require("./global-alerts.controller");
const global_alerts_service_1 = require("./global-alerts.service");
const staff_presence_controller_1 = require("./staff-presence.controller");
const staff_presence_service_1 = require("./staff-presence.service");
const object_storage_service_1 = require("./object-storage.service");
const org_categories_controller_1 = require("./org-categories.controller");
const org_customer_statuses_controller_1 = require("./org-customer-statuses.controller");
const org_customer_purchase_segments_controller_1 = require("./org-customer-purchase-segments.controller");
const org_settings_controller_1 = require("./org-settings.controller");
const org_settings_service_1 = require("./org-settings.service");
const org_order_statuses_controller_1 = require("./org-order-statuses.controller");
const org_order_statuses_service_1 = require("./org-order-statuses.service");
const org_order_queues_controller_1 = require("./org-order-queues.controller");
const org_order_queues_service_1 = require("./org-order-queues.service");
const coupons_controller_1 = require("./coupons.controller");
const coupons_service_1 = require("./coupons.service");
const followups_controller_1 = require("./followups.controller");
const followups_service_1 = require("./followups.service");
const orders_controller_1 = require("./orders.controller");
const order_hold_workflow_service_1 = require("./order-hold-workflow.service");
const order_presence_service_1 = require("./order-presence.service");
const order_realtime_service_1 = require("./order-realtime.service");
const orders_service_1 = require("./orders.service");
const pathao_courier_controller_1 = require("./pathao-courier.controller");
const pathao_courier_service_1 = require("./pathao-courier.service");
const pathao_sync_service_1 = require("./pathao-sync.service");
const carrybee_courier_controller_1 = require("./carrybee-courier.controller");
const carrybee_courier_service_1 = require("./carrybee-courier.service");
const courier_live_tracking_service_1 = require("./courier-live-tracking.service");
const carrybee_sync_service_1 = require("./carrybee-sync.service");
const bdcourier_service_1 = require("./bdcourier.service");
const courier_hub_controller_1 = require("./courier-hub.controller");
const courier_hub_service_1 = require("./courier-hub.service");
const courier_integrations_controller_1 = require("./courier-integrations.controller");
const courier_integrations_service_1 = require("./courier-integrations.service");
const courier_webhook_controller_1 = require("./courier-webhook.controller");
const courier_webhook_service_1 = require("./courier-webhook.service");
const courier_phone_history_controller_1 = require("./courier-phone-history.controller");
const courier_phone_history_service_1 = require("./courier-phone-history.service");
const nav_badges_controller_1 = require("./nav-badges.controller");
const sms_controller_1 = require("./sms.controller");
const sms_service_1 = require("./sms.service");
const sms_followup_service_1 = require("./sms-followup.service");
const click_to_call_controller_1 = require("./click-to-call.controller");
const click_to_call_service_1 = require("./click-to-call.service");
const order_activity_service_1 = require("./order-activity.service");
const order_payments_service_1 = require("./order-payments.service");
const failed_orders_service_1 = require("./failed-orders.service");
const incomplete_orders_service_1 = require("./incomplete-orders.service");
const woo_auto_sync_service_1 = require("./woo-auto-sync.service");
const website_ingest_log_service_1 = require("./website-ingest-log.service");
const product_brands_controller_1 = require("./product-brands.controller");
const products_controller_1 = require("./products.controller");
const recycle_bin_controller_1 = require("./recycle-bin.controller");
const rbac_controller_1 = require("./rbac.controller");
const rbac_service_1 = require("./rbac.service");
const reports_controller_1 = require("./reports.controller");
const reports_service_1 = require("./reports.service");
const tasks_controller_1 = require("./tasks.controller");
const tasks_service_1 = require("./tasks.service");
const campaigns_controller_1 = require("./campaigns.controller");
const meta_ads_controller_1 = require("./meta-ads.controller");
const meta_ads_service_1 = require("./meta-ads.service");
const tiktok_ads_controller_1 = require("./tiktok-ads.controller");
const tiktok_ads_service_1 = require("./tiktok-ads.service");
const tiktok_ads_sync_service_1 = require("./tiktok-ads-sync.service");
const google_ads_controller_1 = require("./google-ads.controller");
const google_ads_service_1 = require("./google-ads.service");
const google_ads_sync_service_1 = require("./google-ads-sync.service");
const meta_capi_service_1 = require("./meta-capi.service");
const meta_ads_sync_service_1 = require("./meta-ads-sync.service");
const campaigns_service_1 = require("./campaigns.service");
const automations_controller_1 = require("./automations.controller");
const automations_service_1 = require("./automations.service");
const support_controller_1 = require("./support.controller");
const support_service_1 = require("./support.service");
const billing_controller_1 = require("./billing.controller");
const billing_service_1 = require("./billing.service");
const website_orders_controller_1 = require("./website-orders.controller");
const website_integrations_service_1 = require("./website-integrations.service");
const website_orders_ingest_service_1 = require("./website-orders-ingest.service");
const incentive_controller_1 = require("./incentive.controller");
const incentive_service_1 = require("./incentive.service");
const security_blocks_controller_1 = require("./security-blocks.controller");
const security_blocks_service_1 = require("./security-blocks.service");
const attendance_controller_1 = require("./attendance.controller");
const attendance_service_1 = require("./attendance.service");
const late_sms_service_1 = require("./late-sms.service");
const hr_people_service_1 = require("./hr-people.service");
const leave_controller_1 = require("./leave.controller");
const leave_kiosk_controller_1 = require("./leave-kiosk.controller");
const leave_service_1 = require("./leave.service");
const roster_controller_1 = require("./roster.controller");
const roster_service_1 = require("./roster.service");
const payroll_controller_1 = require("./payroll.controller");
const payroll_service_1 = require("./payroll.service");
const payroll_activity_service_1 = require("./payroll-activity.service");
const payroll_loan_service_1 = require("./payroll-loan.service");
const payroll_pay_item_import_service_1 = require("./payroll-pay-item-import.service");
const staff_product_purchase_controller_1 = require("./staff-product-purchase.controller");
const staff_product_purchase_service_1 = require("./staff-product-purchase.service");
const employee_career_service_1 = require("./employee-career.service");
const employee_asset_service_1 = require("./employee-asset.service");
const employee_self_service_controller_1 = require("./employee-self-service.controller");
const employee_self_service_service_1 = require("./employee-self-service.service");
const zkteco_adms_controller_1 = require("./zkteco-adms.controller");
const bizmation_import_controller_1 = require("./bizmation-import.controller");
const bizmation_import_service_1 = require("./bizmation-import.service");
let CrmModule = class CrmModule {
};
exports.CrmModule = CrmModule;
exports.CrmModule = CrmModule = tslib_1.__decorate([
    (0, common_1.Module)({
        imports: [auth_module_1.AuthModule],
        controllers: [
            dashboard_controller_1.DashboardController,
            dashboard_layouts_controller_1.DashboardLayoutsController,
            leads_controller_1.LeadsController,
            customers_controller_1.CustomersController,
            contacts_controller_1.ContactsController,
            companies_controller_1.CompaniesController,
            deals_controller_1.DealsController,
            deals_controller_1.PipelineController,
            orders_controller_1.OrdersController,
            sms_controller_1.OrderSmsController,
            sms_controller_1.CustomerSmsController,
            pathao_courier_controller_1.PathaoCourierController,
            carrybee_courier_controller_1.CarrybeeCourierController,
            courier_integrations_controller_1.CourierIntegrationsController,
            courier_webhook_controller_1.CourierWebhookController,
            courier_hub_controller_1.CourierHubController,
            nav_badges_controller_1.NavBadgesController,
            courier_phone_history_controller_1.CourierPhoneHistoryController,
            sms_controller_1.SmsSettingsController,
            click_to_call_controller_1.ClickToCallController,
            website_orders_controller_1.WebsiteIntegrationsController,
            website_orders_controller_1.WebsiteOrdersIngestController,
            security_blocks_controller_1.SecurityBlocksController,
            coupons_controller_1.CouponsController,
            followups_controller_1.FollowupsController,
            rbac_controller_1.RbacController,
            branding_controller_1.BrandingController,
            org_settings_controller_1.OrgSettingsController,
            notifications_controller_1.NotificationsController,
            global_alerts_controller_1.GlobalAlertsController,
            staff_presence_controller_1.StaffPresenceController,
            product_brands_controller_1.ProductBrandsController,
            org_categories_controller_1.OrgCategoriesController,
            org_customer_statuses_controller_1.OrgCustomerStatusesController,
            org_customer_purchase_segments_controller_1.OrgCustomerPurchaseSegmentsController,
            org_order_statuses_controller_1.OrgOrderStatusesController,
            org_order_queues_controller_1.OrgOrderQueuesController,
            products_controller_1.ProductsController,
            inventory_operations_controller_1.InventoryOperationsController,
            inventory_reports_controller_1.InventoryReportsController,
            inventory_advanced_controller_1.InventoryAdvancedController,
            recycle_bin_controller_1.RecycleBinController,
            accounting_controller_1.AccountingController,
            reports_controller_1.ReportsController,
            tasks_controller_1.TasksController,
            campaigns_controller_1.CampaignsController,
            meta_ads_controller_1.MetaAdsController,
            tiktok_ads_controller_1.TikTokAdsController,
            google_ads_controller_1.GoogleAdsController,
            automations_controller_1.AutomationsController,
            support_controller_1.SupportController,
            billing_controller_1.BillingController,
            incentive_controller_1.IncentiveController,
            attendance_controller_1.AttendanceController,
            leave_controller_1.LeaveController,
            leave_kiosk_controller_1.LeaveKioskController,
            roster_controller_1.RosterController,
            payroll_controller_1.PayrollController,
            staff_product_purchase_controller_1.StaffProductPurchaseController,
            employee_self_service_controller_1.EmployeeSelfServiceController,
            zkteco_adms_controller_1.ZktecoAdmsController,
            bizmation_import_controller_1.BizmationImportController,
        ],
        providers: [
            rbac_service_1.RbacService,
            branding_service_1.BrandingService,
            org_settings_service_1.OrgSettingsService,
            dashboard_layout_service_1.DashboardLayoutService,
            district_sales_service_1.DistrictSalesService,
            order_status_chart_service_1.OrderStatusChartService,
            leads_service_1.LeadsService,
            customers_service_1.CustomersService,
            contacts_service_1.ContactsService,
            followups_service_1.FollowupsService,
            accounting_service_1.AccountingService,
            reports_service_1.ReportsService,
            tasks_service_1.TasksService,
            campaigns_service_1.CampaignsService,
            meta_ads_service_1.MetaAdsService,
            tiktok_ads_service_1.TikTokAdsService,
            tiktok_ads_sync_service_1.TikTokAdsSyncService,
            google_ads_service_1.GoogleAdsService,
            google_ads_sync_service_1.GoogleAdsSyncService,
            meta_capi_service_1.MetaCapiService,
            meta_ads_sync_service_1.MetaAdsSyncService,
            automations_service_1.AutomationsService,
            support_service_1.SupportService,
            billing_service_1.BillingService,
            incentive_service_1.IncentiveService,
            leave_service_1.LeaveService,
            roster_service_1.RosterService,
            payroll_service_1.PayrollService,
            payroll_activity_service_1.PayrollActivityService,
            payroll_loan_service_1.PayrollLoanService,
            payroll_pay_item_import_service_1.PayrollPayItemImportService,
            staff_product_purchase_service_1.StaffProductPurchaseService,
            employee_career_service_1.EmployeeCareerService,
            employee_asset_service_1.EmployeeAssetService,
            employee_self_service_service_1.EmployeeSelfServiceService,
            attendance_service_1.AttendanceService,
            late_sms_service_1.LateSmsService,
            hr_people_service_1.HrPeopleService,
            orders_service_1.OrdersService,
            order_realtime_service_1.OrderRealtimeService,
            order_presence_service_1.OrderPresenceService,
            order_hold_workflow_service_1.OrderHoldWorkflowService,
            pathao_courier_service_1.PathaoCourierService,
            pathao_sync_service_1.PathaoSyncService,
            carrybee_courier_service_1.CarrybeeCourierService,
            courier_live_tracking_service_1.CourierLiveTrackingService,
            carrybee_sync_service_1.CarrybeeSyncService,
            courier_integrations_service_1.CourierIntegrationsService,
            courier_webhook_service_1.CourierWebhookService,
            bdcourier_service_1.BdCourierService,
            courier_hub_service_1.CourierHubService,
            courier_phone_history_service_1.CourierPhoneHistoryService,
            sms_service_1.SmsService,
            click_to_call_service_1.ClickToCallService,
            order_activity_service_1.OrderActivityService,
            sms_followup_service_1.SmsFollowupService,
            website_integrations_service_1.WebsiteIntegrationsService,
            website_orders_ingest_service_1.WebsiteOrdersIngestService,
            security_blocks_service_1.SecurityBlocksService,
            order_payments_service_1.OrderPaymentsService,
            failed_orders_service_1.FailedOrdersService,
            incomplete_orders_service_1.IncompleteOrdersService,
            woo_auto_sync_service_1.WooAutoSyncService,
            website_ingest_log_service_1.WebsiteIngestLogService,
            bizmation_import_service_1.BizmationImportService,
            coupons_service_1.CouponsService,
            inventory_catalog_service_1.InventoryCatalogService,
            org_order_statuses_service_1.OrgOrderStatusesService,
            org_order_queues_service_1.OrgOrderQueuesService,
            inventory_operations_service_1.InventoryOperationsService,
            inventory_reports_service_1.InventoryReportsService,
            inventory_advanced_service_1.InventoryAdvancedService,
            inventory_uom_service_1.InventoryUomService,
            object_storage_service_1.ObjectStorageService,
            global_alerts_service_1.GlobalAlertsService,
            staff_presence_service_1.StaffPresenceService,
        ],
        exports: [
            rbac_service_1.RbacService,
            branding_service_1.BrandingService,
            inventory_catalog_service_1.InventoryCatalogService,
            inventory_uom_service_1.InventoryUomService,
            object_storage_service_1.ObjectStorageService,
            org_order_statuses_service_1.OrgOrderStatusesService,
            org_order_queues_service_1.OrgOrderQueuesService,
            customers_service_1.CustomersService,
            billing_service_1.BillingService,
            hr_people_service_1.HrPeopleService,
        ],
    })
], CrmModule);
