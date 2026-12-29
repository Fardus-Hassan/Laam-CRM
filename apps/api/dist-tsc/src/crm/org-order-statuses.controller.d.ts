import type { BulkActionId, OrderStatusDisplayMode, OrderWorkflowGroup } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { OrgOrderStatusesService } from './org-order-statuses.service';
declare class UpsertOrderStatusDto {
    id?: string;
    slug: string;
    label: string;
    labelBn?: string;
    color: string;
    group: OrderWorkflowGroup;
    parentSlug?: string;
    displayMode: OrderStatusDisplayMode;
    showInSidebar?: boolean;
    showInNestedTabs?: boolean;
    sidebarOrder?: number;
    isTerminal?: boolean;
    isDefault?: boolean;
    allowedTransitions?: string[];
    bulkActions?: BulkActionId[];
    showInGroupByStatus?: boolean;
}
declare class ReplaceManyDto {
    statuses: UpsertOrderStatusDto[];
}
export declare class OrgOrderStatusesController {
    private readonly statuses;
    constructor(statuses: OrgOrderStatusesService);
    list(user: AuthUserPayload): Promise<{
        id: string;
        slug: string;
        label: string;
        color: string;
        group: "delivery" | "returns" | "confirm" | "intake" | "fulfillment" | "terminal" | "special";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        isTerminal: boolean;
        isDefault: boolean;
        allowedTransitions: string[];
        bulkActions: ("transfer" | "delete" | "export" | "status_change" | "print_selected" | "print_barcode" | "print_info" | "print_info_2" | "submit_pathao" | "submit_carrybee" | "update_courier_status" | "send_sms" | "set_followup" | "courier_cancel" | "courier_unlink" | "scan_move")[];
        showInGroupByStatus: boolean;
        labelBn?: string | undefined;
        parentSlug?: string | undefined;
        showInSidebar?: boolean | undefined;
        showInNestedTabs?: boolean | undefined;
        sidebarOrder?: number | undefined;
        isSystem?: boolean | undefined;
        orderCount?: number | undefined;
    }[]>;
    upsert(user: AuthUserPayload, body: UpsertOrderStatusDto): Promise<{
        id: string;
        slug: string;
        label: string;
        color: string;
        group: "delivery" | "returns" | "confirm" | "intake" | "fulfillment" | "terminal" | "special";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        isTerminal: boolean;
        isDefault: boolean;
        allowedTransitions: string[];
        bulkActions: ("transfer" | "delete" | "export" | "status_change" | "print_selected" | "print_barcode" | "print_info" | "print_info_2" | "submit_pathao" | "submit_carrybee" | "update_courier_status" | "send_sms" | "set_followup" | "courier_cancel" | "courier_unlink" | "scan_move")[];
        showInGroupByStatus: boolean;
        labelBn?: string | undefined;
        parentSlug?: string | undefined;
        showInSidebar?: boolean | undefined;
        showInNestedTabs?: boolean | undefined;
        sidebarOrder?: number | undefined;
        isSystem?: boolean | undefined;
        orderCount?: number | undefined;
    }>;
    replaceMany(user: AuthUserPayload, body: ReplaceManyDto): Promise<{
        id: string;
        slug: string;
        label: string;
        color: string;
        group: "delivery" | "returns" | "confirm" | "intake" | "fulfillment" | "terminal" | "special";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        isTerminal: boolean;
        isDefault: boolean;
        allowedTransitions: string[];
        bulkActions: ("transfer" | "delete" | "export" | "status_change" | "print_selected" | "print_barcode" | "print_info" | "print_info_2" | "submit_pathao" | "submit_carrybee" | "update_courier_status" | "send_sms" | "set_followup" | "courier_cancel" | "courier_unlink" | "scan_move")[];
        showInGroupByStatus: boolean;
        labelBn?: string | undefined;
        parentSlug?: string | undefined;
        showInSidebar?: boolean | undefined;
        showInNestedTabs?: boolean | undefined;
        sidebarOrder?: number | undefined;
        isSystem?: boolean | undefined;
        orderCount?: number | undefined;
    }[]>;
    remove(user: AuthUserPayload, id: string): Promise<{
        ok: true;
    }>;
}
export {};
//# sourceMappingURL=org-order-statuses.controller.d.ts.map