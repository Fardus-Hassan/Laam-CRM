"use strict";
var OrdersService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrdersService = void 0;
exports.normalizeIncompleteReason = normalizeIncompleteReason;
exports.excludeDisabledMembers = excludeDisabledMembers;
exports.shouldRestockOnStatusChange = shouldRestockOnStatusChange;
exports.incompleteSubmitOrderTime = incompleteSubmitOrderTime;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const address_location_1 = require("./address-location");
const order_access_acl_1 = require("../common/order-access-acl");
const pagination_1 = require("../common/pagination");
const zoned_date_range_1 = require("../common/zoned-date-range");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const incomplete_settings_1 = require("./incomplete-settings");
const carrybee_courier_service_1 = require("./carrybee-courier.service");
const courier_book_error_util_1 = require("./courier-book-error.util");
const coupons_service_1 = require("./coupons.service");
const courier_integrations_service_1 = require("./courier-integrations.service");
const courier_phone_history_service_1 = require("./courier-phone-history.service");
const customers_service_1 = require("./customers.service");
const followups_service_1 = require("./followups.service");
const order_hold_workflow_util_1 = require("./order-hold-workflow.util");
const order_status_chart_service_1 = require("./order-status-chart.service");
const order_realtime_service_1 = require("./order-realtime.service");
const order_activity_service_1 = require("./order-activity.service");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const leads_service_1 = require("./leads.service");
const phone_util_1 = require("./phone.util");
const order_payments_service_1 = require("./order-payments.service");
const org_order_statuses_service_1 = require("./org-order-statuses.service");
const pathao_courier_service_1 = require("./pathao-courier.service");
const pathao_status_defaults_1 = require("./pathao-status.defaults");
const security_blocks_service_1 = require("./security-blocks.service");
const sms_service_1 = require("./sms.service");
const automations_service_1 = require("./automations.service");
const meta_capi_service_1 = require("./meta-capi.service");
function normalizeIncompleteReason(raw, fallback) {
    const trimmed = raw?.trim() ?? '';
    const parsed = types_1.incompleteReasonSchema.safeParse(trimmed);
    if (parsed.success)
        return parsed.data;
    if (/^plugin_[a-z0-9_]{1,32}$/.test(trimmed))
        return trimmed;
    return fallback;
}
/** Drop members turned off on Assignment routing. Empty disabled list = all eligible. */
function excludeDisabledMembers(pool, disabledUserIds) {
    if (!disabledUserIds?.length)
        return pool;
    const disabled = new Set(disabledUserIds);
    return pool.filter((member) => !disabled.has(member.id));
}
/** Fields that change what Pathao or Carrybee already booked. */
const COURIER_LOCKED_EDIT_FIELDS = [
    'customerName',
    'customerPhone',
    'customerEmail',
    'altMobile',
    'shippingAddress',
    'shippingArea',
    'district',
    'source',
    'deliveryCharge',
    'discount',
    'couponCode',
    'customerTag',
    'orderTag',
    'referenceNo',
    'pathaoCity',
    'pathaoZone',
    'pathaoArea',
    'pathaoCityId',
    'pathaoZoneId',
    'pathaoAreaId',
    'carrybeeCity',
    'carrybeeZone',
    'carrybeeArea',
    'carrybeeCityId',
    'carrybeeZoneId',
    'carrybeeAreaId',
    'lineItems',
    'attachmentNames',
    'attachmentUrls',
    'utmSource',
    'utmId',
    'utmContent',
    'utmCampaign',
    'courierWeightKg',
    'courierDeliveryType',
];
/** Same rule as the Incomplete report's "recovered": team-converted, not shopper self-completes. */
const RECOVERED_FROM_INCOMPLETE_WHERE = {
    incompleteResolvedAt: { not: null },
    OR: [
        { incompleteResolvedVia: null },
        { incompleteResolvedVia: { not: 'customer' } },
    ],
};
function isRecoveredFromIncomplete(row) {
    return row.incompleteResolvedAt && row.incompleteResolvedVia !== 'customer'
        ? true
        : undefined;
}
/**
 * Entering these statuses cuts FG stock.
 * Confirmed / processing do NOT cut — stock leaves FG only when sent to courier.
 */
const STOCK_CUT_ON_ENTER_STATUSES = new Set(['in_courier']);
/**
 * Statuses where stock may already be held (incl. legacy confirm-time cuts).
 * Leaving these can restock when backing out of the fulfillment pipeline.
 */
const STOCK_HELD_PIPELINE_STATUSES = new Set([
    'confirmed',
    'processing',
    'processing_2',
    'in_courier',
]);
const FULFILLMENT_WAREHOUSE_REQUIRED_MSG = 'Select a fulfillment warehouse before booking courier (stock is cut from that warehouse)';
/** After stock is cut, these statuses keep inventory deducted (no restock). */
const STOCK_KEEP_DEDUCTED_STATUSES = new Set(['delivered', 'completed']);
/** Customer return completed — restock inventory (manual approve = move to this status). */
const STOCK_RETURN_RESTOCK_STATUSES = new Set(['returned']);
/**
 * A booked parcel is physically with the courier: hold / failed / lost /
 * return-in-transit keep stock deducted. Only these (plus cancel / returned)
 * put it back.
 */
const BOOKED_RESTOCK_ON_LEAVE_STATUSES = new Set([
    'pending',
    'pending_2',
    'pending_3',
]);
/**
 * Restock when cancelling, completing a return, or moving out of a stock-held
 * status back to draft-like statuses (e.g. confirmed → pending). Never on
 * delivered/completed — inventory stays sold.
 */
function shouldRestockOnStatusChange(input) {
    const { prev, next, stockDeducted, courierBooked } = input;
    if (!stockDeducted)
        return false;
    if (next === 'cancelled')
        return true;
    if (STOCK_RETURN_RESTOCK_STATUSES.has(next) &&
        !STOCK_RETURN_RESTOCK_STATUSES.has(prev)) {
        return true;
    }
    return (STOCK_HELD_PIPELINE_STATUSES.has(prev) &&
        !STOCK_HELD_PIPELINE_STATUSES.has(next) &&
        !STOCK_KEEP_DEDUCTED_STATUSES.has(next) &&
        next !== 'pending_return' &&
        next !== 'returned' &&
        (!courierBooked || BOOKED_RESTOCK_ON_LEAVE_STATUSES.has(next)));
}
const ROUTING_MODES = ['auto_split', 'specific_member'];
const OPEN_ORDER_WORKLOAD_STATUSES = new Set([
    'pending',
    'pending_2',
    'pending_3',
    'confirmed',
    'processing',
    'processing_2',
    'hold',
    'hold_followup',
    'courier_hold',
    'in_courier',
    'out_for_delivery',
]);
/** Order still awaiting a scheduled callback — keep linked Followup open. */
const HOLD_CALLBACK_STATUSES = new Set(['hold', 'hold_followup']);
/**
 * Statuses that obsolete any open order-linked follow-up
 * (even if the order was never on Hold — e.g. pending create follow-up).
 */
const ORDER_FOLLOWUP_CLOSE_STATUSES = new Set([
    'confirmed',
    'processing',
    'processing_2',
    'in_courier',
    'out_for_delivery',
    'delivered',
    'completed',
    'cancelled',
    'pending_return',
    'returned',
]);
const ACTIVE_COURIER_WORKLOAD_SLUGS = new Set([
    'order_placed',
    'pending_pickup',
    'picked_up',
    'in_transit',
    'on_hold',
    'partial_delivered',
    'rescheduled',
    'approved_by_shop',
]);
const DEFAULT_STATUSES = [
    { value: 'pending', label: 'Pending' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'hold', label: 'On Hold' },
    { value: 'hold_followup', label: 'Hold Followup' },
    { value: 'processing', label: 'Processing' },
    { value: 'in_courier', label: 'In Courier' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'pending_return', label: 'Pending Return' },
    { value: 'returned', label: 'Returned' },
];
const DEFAULT_PAYMENT_METHODS = [
    { value: 'cod', label: 'Cash on Delivery' },
    { value: 'bkash', label: 'bKash' },
    { value: 'nagad', label: 'Nagad' },
    { value: 'card', label: 'Card' },
    { value: 'paid', label: 'Already Paid' },
];
const DEFAULT_CANCEL_REASONS = [
    { value: 'customer_cancelled', label: 'Customer cancelled' },
    { value: 'wrong_order', label: 'Wrong order' },
    { value: 'duplicate_order', label: 'Duplicate order' },
    { value: 'out_of_stock', label: 'Out of stock' },
    { value: 'fake_order', label: 'Fake or suspicious order' },
    { value: 'price_issue', label: 'Price issue' },
    { value: 'delivery_delay', label: 'Delivery delay' },
    { value: 'other', label: 'Other' },
];
const DEFAULT_HOLD_REASONS = [
    { value: 'customer_unreachable', label: 'Customer not reachable' },
    { value: 'customer_requested', label: 'Customer asked to wait' },
    { value: 'address_confirmation', label: 'Address confirmation needed' },
    { value: 'payment_pending', label: 'Payment pending' },
    { value: 'stock_check', label: 'Stock check' },
    { value: 'other', label: 'Other' },
];
function statusReasonKind(status) {
    const slug = status.trim().toLowerCase();
    if (slug === 'hold')
        return 'hold_reason';
    if (slug === 'cancelled' || slug === 'canceled')
        return 'cancel_reason';
    return null;
}
const DEFAULT_SOURCES = [
    { value: 'telesales', label: 'TeleSales' },
    { value: 'facebook', label: 'Facebook' },
    { value: 'website', label: 'Website' },
    { value: 'ecommerce', label: 'Online Store' },
    { value: 'call', label: 'Call' },
    { value: 'walk_in', label: 'Walk-in' },
];
const DEFAULT_DISTRICTS = [
    'Dhaka',
    'Chittagong',
    'Sylhet',
    'Rajshahi',
    'Khulna',
    'Barishal',
    'Rangpur',
    'Mymensingh',
    'Gazipur',
    'Narayanganj',
];
const DEFAULT_ORDER_TAGS = [];
const DEFAULT_CUSTOMER_TAGS = [];
/** Shop clock can sit slightly after the lead. Longer than this is a real submit. */
const INCOMPLETE_SUBMIT_MATCHES_LEAD_MS = 2 * 60 * 1000;
/**
 * Date used for lists and the Today filter when an Incomplete lead becomes a real order.
 * A shop time at or before the lead is the checkout start, not the submit — use when the
 * submit reached the CRM. A later shop time is kept, and never set in the future.
 */
function incompleteSubmitOrderTime(incompleteAt, resolvedAt, now) {
    const lead = incompleteAt.getTime();
    const received = Math.max(now.getTime(), lead);
    const submit = resolvedAt?.getTime();
    if (submit == null || Number.isNaN(submit) || submit <= lead + INCOMPLETE_SUBMIT_MATCHES_LEAD_MS) {
        return new Date(received);
    }
    if (submit > received)
        return new Date(received);
    return new Date(submit);
}
const navStatusCountCache = new Map();
/** Short TTL only; mutations also clear the cache so badges stay in sync with the list. */
const NAV_STATUS_COUNT_TTL_MS = 5_000;
function clearNavStatusCountCache(organizationId) {
    if (!organizationId) {
        navStatusCountCache.clear();
        return;
    }
    const needle = `"${organizationId}"`;
    for (const key of navStatusCountCache.keys()) {
        if (key.includes(needle))
            navStatusCountCache.delete(key);
    }
}
let OrdersService = OrdersService_1 = class OrdersService {
    constructor(prisma, coupons, inventory, leads, customers, followups, pathao, carrybee, courierIntegrations, courierPhoneHistory, orderPayments, orgOrderStatuses, sms, automations, securityBlocks, pathaoSync, carrybeeSync, orderRealtime, orderActivity, metaCapi) {
        this.prisma = prisma;
        this.coupons = coupons;
        this.inventory = inventory;
        this.leads = leads;
        this.customers = customers;
        this.followups = followups;
        this.pathao = pathao;
        this.carrybee = carrybee;
        this.courierIntegrations = courierIntegrations;
        this.courierPhoneHistory = courierPhoneHistory;
        this.orderPayments = orderPayments;
        this.orgOrderStatuses = orgOrderStatuses;
        this.sms = sms;
        this.automations = automations;
        this.securityBlocks = securityBlocks;
        this.pathaoSync = pathaoSync;
        this.carrybeeSync = carrybeeSync;
        this.orderRealtime = orderRealtime;
        this.orderActivity = orderActivity;
        this.metaCapi = metaCapi;
        this.logger = new common_1.Logger(OrdersService_1.name);
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization required');
        }
    }
    normalizeRoutingMode(value) {
        if (value === 'specific_member')
            return 'specific_member';
        return 'auto_split';
    }
    async getOrCreateRoutingConfig(organizationId) {
        const existing = await this.prisma.orgRoutingConfig.findUnique({
            where: { organizationId },
        });
        if (existing)
            return existing;
        return this.prisma.orgRoutingConfig.create({
            data: {
                organizationId,
                orderMode: 'auto_split',
                orderTeamIds: [],
                courierMode: 'auto_split',
                courierTeamIds: [],
            },
        });
    }
    normalizeTeamIds(values) {
        return [...new Set((values ?? []).map((v) => v.trim()).filter(Boolean))];
    }
    async resolveTeamMemberPool(organizationId, teamIds) {
        const normalized = this.normalizeTeamIds(teamIds);
        if (!normalized.length)
            return [];
        const teams = await this.prisma.team.findMany({
            where: { organizationId, id: { in: normalized } },
            select: { id: true, leaderUserId: true },
        });
        const leaderIds = teams.map((team) => team.leaderUserId);
        const members = await this.prisma.user.findMany({
            where: {
                organizationId,
                status: 'active',
                OR: [
                    { teamId: { in: normalized } },
                    ...(leaderIds.length ? [{ id: { in: leaderIds } }] : []),
                ],
            },
            select: { id: true, name: true, teamId: true },
        });
        return members;
    }
    async resolveLeastLoadUser(organizationId, scope, pool, loadMemo, 
    /** Also count these statuses as workload (status rules, e.g. incomplete). */
    extraWorkloadStatuses = []) {
        if (!pool.length)
            return null;
        const ids = pool.map((m) => m.id);
        const counts = scope === 'order'
            ? await this.prisma.order.groupBy({
                by: ['assignedUserId'],
                where: {
                    organizationId,
                    deletedAt: null,
                    assignedUserId: { in: ids },
                    status: {
                        in: [
                            ...new Set([
                                ...OPEN_ORDER_WORKLOAD_STATUSES,
                                ...extraWorkloadStatuses,
                            ]),
                        ],
                    },
                },
                _count: { _all: true },
            })
            : await this.prisma.order.groupBy({
                by: ['logisticAssignedUserId'],
                where: {
                    organizationId,
                    deletedAt: null,
                    logisticAssignedUserId: { in: ids },
                    courierStatusSlug: { in: [...ACTIVE_COURIER_WORKLOAD_SLUGS] },
                },
                _count: { _all: true },
            });
        const base = new Map();
        for (const m of pool)
            base.set(m.id, 0);
        for (const row of counts) {
            const key = scope === 'order'
                ? row.assignedUserId
                : row
                    .logisticAssignedUserId;
            if (key)
                base.set(key, row._count._all);
        }
        if (loadMemo) {
            for (const [id, delta] of loadMemo.entries()) {
                base.set(id, (base.get(id) ?? 0) + delta);
            }
        }
        const sorted = [...pool].sort((a, b) => {
            const diff = (base.get(a.id) ?? 0) - (base.get(b.id) ?? 0);
            if (diff !== 0)
                return diff;
            return a.name.localeCompare(b.name);
        });
        const pick = sorted[0];
        if (!pick)
            return null;
        return { userId: pick.id, userName: pick.name };
    }
    parseStatusRules(raw) {
        const parsed = types_1.orgStatusRoutingRuleSchema.array().safeParse(raw);
        return parsed.success ? parsed.data : [];
    }
    async getRoutingConfig(organizationId) {
        const cfg = await this.getOrCreateRoutingConfig(organizationId);
        return {
            statusRules: this.parseStatusRules(cfg.statusRules),
            orderRouting: {
                mode: this.normalizeRoutingMode(cfg.orderMode),
                teamIds: cfg.orderTeamIds ?? [],
                assigneeUserId: cfg.orderAssigneeUserId ?? undefined,
                disabledUserIds: cfg.orderDisabledUserIds ?? [],
            },
            courierRouting: {
                mode: this.normalizeRoutingMode(cfg.courierMode),
                teamIds: cfg.courierTeamIds ?? [],
                assigneeUserId: cfg.courierAssigneeUserId ?? undefined,
                disabledUserIds: cfg.courierDisabledUserIds ?? [],
            },
        };
    }
    async updateRoutingConfig(organizationId, input) {
        const current = await this.getOrCreateRoutingConfig(organizationId);
        const nextOrderMode = this.normalizeRoutingMode(input.orderRouting?.mode ?? current.orderMode);
        const nextCourierMode = this.normalizeRoutingMode(input.courierRouting?.mode ?? current.courierMode);
        const nextOrderTeams = this.normalizeTeamIds(input.orderRouting?.teamIds ?? current.orderTeamIds);
        const nextCourierTeams = this.normalizeTeamIds(input.courierRouting?.teamIds ?? current.courierTeamIds);
        if (!ROUTING_MODES.includes(nextOrderMode) ||
            !ROUTING_MODES.includes(nextCourierMode)) {
            throw new common_1.BadRequestException('Invalid routing mode');
        }
        const validateMember = async (teamIds, userId, label, disabledUserIds = []) => {
            if (!userId)
                return null;
            const user = await this.prisma.user.findFirst({
                where: {
                    organizationId,
                    id: userId,
                    status: 'active',
                },
                select: { id: true, teamId: true },
            });
            if (!user)
                throw new common_1.BadRequestException(`${label} assignee not found`);
            if (teamIds.length) {
                const pool = await this.resolveTeamMemberPool(organizationId, teamIds);
                if (!pool.some((member) => member.id === user.id)) {
                    throw new common_1.BadRequestException(`${label} assignee must be a member of selected team(s)`);
                }
            }
            if (disabledUserIds.includes(user.id)) {
                throw new common_1.BadRequestException(`${label} assignee is turned off in the team pool — turn them on or pick someone else`);
            }
            return user.id;
        };
        const resolveAssigneeForMode = async (mode, teamIds, requestedAssignee, fallbackAssignee, label, disabledUserIds) => {
            // Auto-split never keeps a specific assignee — clear stale DB values so
            // saves from status rules / pool toggles are not blocked.
            if (mode === 'auto_split')
                return null;
            return validateMember(teamIds, requestedAssignee || fallbackAssignee, label, disabledUserIds);
        };
        const normalizeDisabled = async (teamIds, raw, label, mode) => {
            const requested = this.normalizeTeamIds(raw);
            if (!requested.length)
                return [];
            if (!teamIds.length) {
                throw new common_1.BadRequestException(`Select team(s) before turning members off for ${label}`);
            }
            const pool = await this.resolveTeamMemberPool(organizationId, teamIds);
            const poolIds = new Set(pool.map((m) => m.id));
            const disabled = requested.filter((id) => poolIds.has(id));
            if (mode === 'auto_split' && pool.length > 0 && disabled.length >= pool.length) {
                throw new common_1.BadRequestException(`Keep at least one member on for ${label} auto split`);
            }
            return disabled;
        };
        const orderDisabledUserIds = await normalizeDisabled(nextOrderTeams, input.orderRouting?.disabledUserIds ?? current.orderDisabledUserIds, 'order routing', nextOrderMode);
        const courierDisabledUserIds = await normalizeDisabled(nextCourierTeams, input.courierRouting?.disabledUserIds ?? current.courierDisabledUserIds, 'courier routing', nextCourierMode);
        const orderAssigneeUserId = await resolveAssigneeForMode(nextOrderMode, nextOrderTeams, input.orderRouting?.assigneeUserId, current.orderAssigneeUserId, 'Order routing', orderDisabledUserIds);
        const courierAssigneeUserId = await resolveAssigneeForMode(nextCourierMode, nextCourierTeams, input.courierRouting?.assigneeUserId, current.courierAssigneeUserId, 'Courier routing', courierDisabledUserIds);
        let statusRules;
        if (input.statusRules !== undefined) {
            statusRules = [];
            const seen = new Set();
            for (const rule of input.statusRules) {
                const status = rule.status?.trim();
                if (!status)
                    throw new common_1.BadRequestException('Status rule needs a status');
                if (seen.has(status)) {
                    throw new common_1.BadRequestException(`Duplicate routing rule for ${status}`);
                }
                if (!(await this.orgOrderStatuses.isValidStatus(organizationId, status))) {
                    throw new common_1.BadRequestException(`Invalid order status: ${status}`);
                }
                seen.add(status);
                const mode = this.normalizeRoutingMode(rule.mode);
                const teamIds = this.normalizeTeamIds(rule.teamIds);
                if (mode === 'auto_split' && !teamIds.length) {
                    throw new common_1.BadRequestException(`Select at least one team for ${status} auto split`);
                }
                const disabledUserIds = await normalizeDisabled(teamIds, rule.disabledUserIds, status, mode);
                const assigneeUserId = mode === 'specific_member'
                    ? await validateMember(teamIds, rule.assigneeUserId, status, disabledUserIds)
                    : null;
                if (mode === 'specific_member' && !assigneeUserId) {
                    throw new common_1.BadRequestException(`Select a member for ${status}`);
                }
                statusRules.push({
                    status,
                    mode,
                    teamIds,
                    disabledUserIds,
                    ...(assigneeUserId ? { assigneeUserId } : {}),
                });
            }
        }
        await this.prisma.orgRoutingConfig.update({
            where: { organizationId },
            data: {
                ...(statusRules ? { statusRules } : {}),
                orderMode: nextOrderMode,
                orderTeamIds: nextOrderTeams,
                orderAssigneeUserId,
                orderDisabledUserIds,
                courierMode: nextCourierMode,
                courierTeamIds: nextCourierTeams,
                courierAssigneeUserId,
                courierDisabledUserIds,
            },
        });
        return this.getRoutingConfig(organizationId);
    }
    async resolveRoutingAssignee(organizationId, scope, override, loadMemo, extraWorkloadStatuses = []) {
        const cfg = await this.getOrCreateRoutingConfig(organizationId);
        const configuredMode = scope === 'order' ? cfg.orderMode : cfg.courierMode;
        const configuredTeamIds = scope === 'order' ? cfg.orderTeamIds : cfg.courierTeamIds;
        const configuredUserId = scope === 'order' ? cfg.orderAssigneeUserId : cfg.courierAssigneeUserId;
        const mode = this.normalizeRoutingMode(override?.mode ?? configuredMode);
        // Empty override teamIds must not wipe org defaults (`[] ?? configured` stays []).
        const teamIds = this.normalizeTeamIds(override?.teamIds != null && override.teamIds.length > 0
            ? override.teamIds
            : configuredTeamIds);
        const explicitUserId = override?.assigneeUserId?.trim() || configuredUserId || null;
        const configuredDisabled = scope === 'order'
            ? (cfg.orderDisabledUserIds ?? [])
            : (cfg.courierDisabledUserIds ?? []);
        const disabledUserIds = this.normalizeTeamIds(override?.disabledUserIds ?? configuredDisabled);
        const pool = excludeDisabledMembers(await this.resolveTeamMemberPool(organizationId, teamIds), disabledUserIds);
        if (mode === 'specific_member') {
            if (!explicitUserId)
                return null;
            if (disabledUserIds.includes(explicitUserId))
                return null;
            const match = pool.find((u) => u.id === explicitUserId);
            if (match)
                return { userId: match.id, userName: match.name };
            const user = await this.prisma.user.findFirst({
                where: { id: explicitUserId, organizationId, status: 'active' },
                select: { id: true, name: true },
            });
            if (!user)
                return null;
            return { userId: user.id, userName: user.name };
        }
        const pick = await this.resolveLeastLoadUser(organizationId, scope, pool, loadMemo, extraWorkloadStatuses);
        return pick;
    }
    /** Agent from the org's per-status rule, or null when no rule / no active member. */
    async statusRoutingPick(organizationId, status) {
        const cfg = await this.getOrCreateRoutingConfig(organizationId);
        const rule = this.parseStatusRules(cfg.statusRules).find((r) => r.status === status);
        if (!rule)
            return null;
        return this.resolveRoutingAssignee(organizationId, 'order', {
            mode: rule.mode,
            teamIds: rule.teamIds,
            assigneeUserId: rule.assigneeUserId,
            disabledUserIds: rule.disabledUserIds,
        }, undefined, [status]);
    }
    /** First confirm/fulfillment status freezes sales KPI credit. Hold/pending/cancel never credit. */
    async shouldSnapshotOrderCredit(organizationId, status) {
        const slug = status.trim().toLowerCase();
        if (!slug)
            return false;
        const blocked = new Set([
            'pending',
            'pending_2',
            'pending_3',
            'hold',
            'hold_followup',
            'cancelled',
            'canceled',
            'failed',
            'duplicate',
            'returned',
            'pending_return',
        ]);
        if (blocked.has(slug) || slug.includes('hold'))
            return false;
        if (slug.startsWith('confirmed'))
            return true;
        const fulfillment = new Set([
            'processing',
            'in_courier',
            'delivered',
            'completed',
            'hand_delivery_completed',
        ]);
        if (fulfillment.has(slug))
            return true;
        const meta = await this.orgOrderStatuses.getStatusMeta(organizationId, slug);
        if (!meta)
            return false;
        if (meta.group === 'confirm')
            return true;
        if (meta.group === 'fulfillment' || meta.group === 'delivery')
            return true;
        return false;
    }
    async logisticFieldsForBook(organizationId, existing, override, loadMemo) {
        if (existing.logisticAssignedUserId ||
            existing.logisticAssignedAgentName?.trim()) {
            return {};
        }
        const pick = await this.resolveRoutingAssignee(organizationId, 'courier', override, loadMemo);
        if (!pick)
            return {};
        if (loadMemo) {
            loadMemo.set(pick.userId, (loadMemo.get(pick.userId) ?? 0) + 1);
        }
        return {
            logisticAssignedUserId: pick.userId,
            logisticAssignedAgentName: pick.userName,
        };
    }
    deriveInboundIncentiveFlags(input) {
        return (0, types_1.deriveInboundIncentiveFlags)(input);
    }
    readIncentiveEventCredits(existing) {
        if (!Array.isArray(existing))
            return null;
        return existing;
    }
    appendIncentiveEventCredits(existing, credits) {
        const prev = this.readIncentiveEventCredits(existing) ?? [];
        const next = [...prev];
        for (const credit of credits) {
            const already = credit.kind === 'survey'
                ? next.some((row) => row.kind === 'survey')
                : next.some((row) => row.kind === credit.kind &&
                    ((credit.userId && row.userId === credit.userId) ||
                        (!credit.userId &&
                            row.agentName.trim().toLowerCase() ===
                                credit.agentName.trim().toLowerCase())));
            if (!already)
                next.push(credit);
        }
        return next;
    }
    async resolveUserTeamMap(organizationId, userIds) {
        const ids = [
            ...new Set(userIds
                .map((id) => id?.trim())
                .filter((id) => Boolean(id))),
        ];
        if (!ids.length)
            return new Map();
        const users = await this.prisma.user.findMany({
            where: { organizationId, id: { in: ids } },
            select: {
                id: true,
                teamId: true,
                team: { select: { name: true } },
            },
        });
        return new Map(users.map((user) => [
            user.id,
            {
                teamId: user.teamId ?? null,
                teamName: user.team?.name?.trim() || null,
            },
        ]));
    }
    async resolveTeamNameById(organizationId, teamIds) {
        const ids = [
            ...new Set(teamIds
                .map((id) => id?.trim())
                .filter((id) => Boolean(id))),
        ];
        if (!ids.length)
            return new Map();
        const teams = await this.prisma.team.findMany({
            where: { organizationId, id: { in: ids } },
            select: { id: true, name: true },
        });
        return new Map(teams
            .map((team) => [team.id, team.name.trim()])
            .filter((entry) => Boolean(entry[1])));
    }
    withTouchTeam(touch, teamByUserId, teamNameById) {
        if (touch.teamName?.trim()) {
            return {
                ...touch,
                teamName: touch.teamName.trim(),
            };
        }
        if (touch.teamId?.trim()) {
            const fromId = teamNameById?.get(touch.teamId.trim());
            if (fromId) {
                return { ...touch, teamId: touch.teamId.trim(), teamName: fromId };
            }
        }
        const fromUser = touch.userId?.trim() && teamByUserId
            ? teamByUserId.get(touch.userId.trim())
            : undefined;
        if (fromUser?.teamName || fromUser?.teamId) {
            return {
                ...touch,
                teamId: touch.teamId ?? fromUser.teamId,
                teamName: fromUser.teamName,
            };
        }
        return touch;
    }
    buildEmployeeTouches(input) {
        const byKey = new Map();
        const upsert = (userId, name, role, team) => {
            const trimmed = name?.trim();
            if (!trimmed && !userId)
                return;
            const key = userId?.trim() || `n:${trimmed.toLowerCase()}`;
            const fromUser = userId?.trim() && input.teamByUserId
                ? input.teamByUserId.get(userId.trim())
                : undefined;
            const teamId = team?.teamId ?? fromUser?.teamId ?? null;
            const teamName = team?.teamName?.trim() || fromUser?.teamName?.trim() || null;
            const current = byKey.get(key) ?? {
                userId: userId?.trim() || null,
                name: trimmed || 'Member',
                roles: [],
                teamId,
                teamName,
            };
            if (!current.roles.includes(role))
                current.roles.push(role);
            if (trimmed)
                current.name = trimmed;
            if (!current.teamName && teamName)
                current.teamName = teamName;
            if (!current.teamId && teamId)
                current.teamId = teamId;
            byKey.set(key, current);
        };
        upsert(input.assignedUserId, input.assignedAgentName, 'assignee');
        upsert(input.logisticAssignedUserId, input.logisticAssignedAgentName, 'logistic');
        upsert(input.orderCreditUserId, input.orderCreditAgentName, 'credit');
        for (const credit of input.eventCredits ?? []) {
            const role = credit.kind === 'cross_sell'
                ? 'cross_sell'
                : credit.kind === 'upsell'
                    ? 'upsell'
                    : credit.kind === 'recovery'
                        ? 'recovery'
                        : credit.kind === 'survey'
                            ? 'survey'
                            : 'actor';
            upsert(credit.userId, credit.agentName, role, {
                teamId: credit.teamId,
                teamName: credit.teamName,
            });
        }
        return [...byKey.values()];
    }
    /** Active survey_count assignment = Relationship structure member. */
    async userHasSurveyStructure(organizationId, userId) {
        const id = userId?.trim();
        if (!id)
            return false;
        const today = new Date();
        const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
        const row = await this.prisma.incentiveAssignment.findFirst({
            where: {
                organizationId,
                userId: id,
                isActive: true,
                startsOn: { lte: day },
                OR: [{ endsOn: null }, { endsOn: { gte: day } }],
                plan: { isActive: true, metricType: 'survey_count' },
            },
            select: { id: true },
        });
        return Boolean(row);
    }
    async ensureSurveyCompletedOrderTag(organizationId) {
        await this.ensureFormOptions(organizationId);
        const rows = await this.prisma.orderFormOption.findMany({
            where: { organizationId, kind: 'order_tag' },
            select: { id: true, value: true, label: true, isActive: true },
        });
        const existing = rows.find((row) => (0, types_1.isSurveyCompletedOrderTag)(row.value));
        if (existing) {
            if (!existing.isActive ||
                existing.value !== types_1.SURVEY_COMPLETED_ORDER_TAG ||
                existing.label !== types_1.SURVEY_COMPLETED_ORDER_TAG) {
                await this.prisma.orderFormOption.update({
                    where: { id: existing.id },
                    data: {
                        value: types_1.SURVEY_COMPLETED_ORDER_TAG,
                        label: types_1.SURVEY_COMPLETED_ORDER_TAG,
                        isActive: true,
                    },
                });
            }
            return;
        }
        const sortRow = await this.prisma.orderFormOption.findFirst({
            where: { organizationId, kind: 'order_tag' },
            orderBy: { sortOrder: 'desc' },
            select: { sortOrder: true },
        });
        await this.prisma.orderFormOption.create({
            data: {
                organizationId,
                kind: 'order_tag',
                value: types_1.SURVEY_COMPLETED_ORDER_TAG,
                label: types_1.SURVEY_COMPLETED_ORDER_TAG,
                sortOrder: (sortRow?.sortOrder ?? 0) + 1,
                isActive: true,
            },
        });
    }
    async assertCanSetSurveyCompletedTag(organizationId, actor, nextTag, prevTag) {
        if (!(0, types_1.isSurveyCompletedOrderTag)(nextTag))
            return;
        if ((0, types_1.isSurveyCompletedOrderTag)(prevTag))
            return;
        const allowed = await this.userHasSurveyStructure(organizationId, actor.userId);
        if (!allowed) {
            throw new common_1.BadRequestException(`"${types_1.SURVEY_COMPLETED_ORDER_TAG}" is only for members on a Relationship survey KPI structure`);
        }
    }
    async buildSurveyEventCredit(organizationId, actor, existingCredits) {
        if (!actor.userId?.trim())
            return null;
        const prev = this.readIncentiveEventCredits(existingCredits) ?? [];
        if (prev.some((row) => row.kind === 'survey'))
            return null;
        const actorUser = await this.prisma.user.findFirst({
            where: { id: actor.userId, organizationId },
            select: { teamId: true, team: { select: { name: true } } },
        });
        return [
            {
                userId: actor.userId,
                agentName: actor.name?.trim() || 'Member',
                at: new Date().toISOString(),
                kind: 'survey',
                teamId: actorUser?.teamId ?? null,
                teamName: actorUser?.team?.name?.trim() || null,
            },
        ];
    }
    resolveEmployeeTouchesForRow(row, teamByUserId, teamNameById) {
        const raw = row.employeeTouches;
        const built = Array.isArray(raw) && raw.length
            ? raw
            : this.buildEmployeeTouches({
                assignedUserId: row.assignedUserId,
                assignedAgentName: row.assignedAgentName,
                logisticAssignedUserId: row.logisticAssignedUserId,
                logisticAssignedAgentName: row.logisticAssignedAgentName,
                orderCreditUserId: row.orderCreditUserId,
                orderCreditAgentName: row.orderCreditAgentName,
                eventCredits: this.readIncentiveEventCredits(row.incentiveEventCredits),
                teamByUserId,
            });
        return built.map((touch) => this.withTouchTeam(touch, teamByUserId, teamNameById));
    }
    async ensureFormOptions(organizationId) {
        const existing = await this.prisma.orderFormOption.findMany({
            where: { organizationId },
            select: { kind: true },
        });
        const kinds = new Set(existing.map((row) => row.kind));
        const rows = [];
        const addKind = (kind, items) => {
            if (kinds.has(kind) || items.length === 0)
                return;
            items.forEach((item, index) => rows.push({
                organizationId,
                kind,
                value: item.value,
                label: item.label,
                sortOrder: index,
            }));
        };
        addKind('status', DEFAULT_STATUSES);
        addKind('payment_method', DEFAULT_PAYMENT_METHODS);
        addKind('source', DEFAULT_SOURCES);
        addKind('district', DEFAULT_DISTRICTS.map((name) => ({ value: name, label: name })));
        addKind('order_tag', DEFAULT_ORDER_TAGS.map((name) => ({ value: name, label: name })));
        addKind('customer_tag', DEFAULT_CUSTOMER_TAGS.map((name) => ({ value: name, label: name })));
        addKind('cancel_reason', DEFAULT_CANCEL_REASONS);
        addKind('hold_reason', DEFAULT_HOLD_REASONS);
        if (!kinds.has('default_courier_note')) {
            rows.push({
                organizationId,
                kind: 'default_courier_note',
                value: 'default',
                label: '',
                sortOrder: 0,
            });
        }
        if (!kinds.has('default_shipping')) {
            rows.push({
                organizationId,
                kind: 'default_shipping',
                value: 'default',
                label: '0',
                sortOrder: 0,
            });
        }
        if (!kinds.has('customer_create_source')) {
            rows.push({
                organizationId,
                kind: 'customer_create_source',
                value: types_1.DEFAULT_ORDER_SOURCE,
                label: 'TeleSales',
                sortOrder: 0,
            });
        }
        if (rows.length === 0) {
            await this.ensureTeleSalesSourceDefaults(organizationId);
            return;
        }
        await this.prisma.orderFormOption.createMany({ data: rows });
        await this.ensureTeleSalesSourceDefaults(organizationId);
    }
    /** Seed TeleSales + migrate unset customer→create default to TeleSales. */
    async ensureTeleSalesSourceDefaults(organizationId) {
        const existingTele = await this.prisma.orderFormOption.findFirst({
            where: { organizationId, kind: 'source', value: types_1.DEFAULT_ORDER_SOURCE },
            select: { id: true },
        });
        if (!existingTele) {
            const maxSort = await this.prisma.orderFormOption.aggregate({
                where: { organizationId, kind: 'source' },
                _max: { sortOrder: true },
            });
            await this.prisma.orderFormOption.create({
                data: {
                    organizationId,
                    kind: 'source',
                    value: types_1.DEFAULT_ORDER_SOURCE,
                    label: 'TeleSales',
                    isActive: true,
                    sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
                },
            });
        }
        await this.prisma.orderFormOption.updateMany({
            where: {
                organizationId,
                kind: 'customer_create_source',
                value: '__none__',
            },
            data: {
                value: types_1.DEFAULT_ORDER_SOURCE,
                label: 'TeleSales',
            },
        });
        // Keep ecommerce source label aligned with dashboard ("Online Store").
        await this.prisma.orderFormOption.updateMany({
            where: {
                organizationId,
                kind: 'source',
                value: 'ecommerce',
                NOT: { label: 'Online Store' },
            },
            data: { label: 'Online Store' },
        });
    }
    async getFormOptions(organizationId, viewerUserId) {
        await this.ensureFormOptions(organizationId);
        await this.ensureSurveyCompletedOrderTag(organizationId);
        await this.orgOrderStatuses.ensureSeeded(organizationId);
        const rows = await this.prisma.orderFormOption.findMany({
            where: { organizationId, isActive: true },
            orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
        });
        const canSurveyTag = await this.userHasSurveyStructure(organizationId, viewerUserId);
        const pick = (kind) => rows
            .filter((r) => r.kind === kind)
            .filter((r) => kind !== 'order_tag' ||
            canSurveyTag ||
            !(0, types_1.isSurveyCompletedOrderTag)(r.value))
            .map((r) => ({ value: r.value, label: r.label }));
        const noteRow = rows.find((r) => r.kind === 'default_courier_note');
        const shippingRow = rows.find((r) => r.kind === 'default_shipping');
        const customerCreateSourceRow = rows.find((r) => r.kind === 'customer_create_source') ??
            (await this.prisma.orderFormOption.findFirst({
                where: { organizationId, kind: 'customer_create_source' },
            }));
        const customerCreateSource = !customerCreateSourceRow || customerCreateSourceRow.value === '__none__'
            ? types_1.DEFAULT_ORDER_SOURCE
            : customerCreateSourceRow.value;
        return {
            statuses: pick('status'),
            paymentMethods: pick('payment_method'),
            sources: pick('source'),
            districts: (0, address_location_1.listDistrictOptions)(),
            orderTags: pick('order_tag'),
            customerTags: pick('customer_tag'),
            cancelReasons: pick('cancel_reason'),
            holdReasons: pick('hold_reason'),
            pathaoCities: (0, address_location_1.listPathaoCityOptions)(),
            pathaoZones: (0, address_location_1.listPathaoZoneOptions)(),
            defaultCourierNote: noteRow?.label ?? '',
            defaultShipping: Number(shippingRow?.label ?? 0) || 0,
            customerCreateSource,
        };
    }
    async setCustomerCreateSource(organizationId, sourceValue) {
        await this.ensureFormOptions(organizationId);
        const value = sourceValue.trim();
        let label = 'Not set';
        let storedValue = '__none__';
        if (value) {
            const source = await this.prisma.orderFormOption.findFirst({
                where: { organizationId, kind: 'source', value, isActive: true },
            });
            if (!source) {
                throw new common_1.BadRequestException('Select an active order source');
            }
            storedValue = source.value;
            label = source.label;
        }
        const existing = await this.prisma.orderFormOption.findFirst({
            where: { organizationId, kind: 'customer_create_source' },
        });
        if (existing) {
            await this.prisma.orderFormOption.update({
                where: { id: existing.id },
                data: { value: storedValue, label, isActive: true },
            });
        }
        else {
            await this.prisma.orderFormOption.create({
                data: {
                    organizationId,
                    kind: 'customer_create_source',
                    value: storedValue,
                    label,
                    sortOrder: 0,
                    isActive: true,
                },
            });
        }
        return { customerCreateSource: value };
    }
    async clearCustomerCreateSourceIfMatches(organizationId, sourceValue) {
        await this.prisma.orderFormOption.updateMany({
            where: {
                organizationId,
                kind: 'customer_create_source',
                value: sourceValue,
            },
            data: { value: '__none__', label: 'Not set' },
        });
    }
    async listFormOptionRows(organizationId, kind) {
        await this.ensureFormOptions(organizationId);
        return this.prisma.orderFormOption.findMany({
            where: {
                organizationId,
                ...(kind ? { kind } : {}),
            },
            orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
        });
    }
    async createFormOption(organizationId, input) {
        await this.ensureFormOptions(organizationId);
        const kind = input.kind.trim();
        const label = input.label.trim();
        const requested = (input.value ?? '').trim().replace(/\s+/g, '_').toLowerCase();
        const fromLabel = label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '');
        const generated = fromLabel
            ? /^[a-z]/.test(fromLabel)
                ? fromLabel
                : `n_${fromLabel}`
            : 'option';
        const value = requested || generated;
        if (!kind || !value || !label) {
            throw new common_1.BadRequestException('kind and label are required');
        }
        if (kind === 'district') {
            throw new common_1.BadRequestException('Districts are the fixed Bangladesh list');
        }
        if (kind === 'default_courier_note' ||
            kind === 'default_shipping' ||
            kind === 'customer_create_source') {
            throw new common_1.BadRequestException('Use the dedicated setting for this option');
        }
        const maxSort = await this.prisma.orderFormOption.aggregate({
            where: { organizationId, kind },
            _max: { sortOrder: true },
        });
        try {
            return await this.prisma.orderFormOption.create({
                data: {
                    organizationId,
                    kind,
                    value,
                    label,
                    sortOrder: input.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
                    isActive: true,
                },
            });
        }
        catch {
            throw new common_1.BadRequestException('Option with this value already exists');
        }
    }
    /** Upsert a status into org status config + form options whitelist. */
    async ensureStatusFormOption(organizationId, input) {
        await this.ensureFormOptions(organizationId);
        const value = input.value.trim().replace(/\s+/g, '_').toLowerCase();
        if (!value || !/^[a-z][a-z0-9_]*$/.test(value)) {
            throw new common_1.BadRequestException('Invalid status slug');
        }
        const label = input.label?.trim() ||
            value
                .split('_')
                .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
                .join(' ');
        const before = await this.prisma.orgOrderStatus.findUnique({
            where: { organizationId_slug: { organizationId, slug: value } },
        });
        await this.orgOrderStatuses.upsert(organizationId, {
            slug: value,
            label,
            color: before?.color ?? 'hsl(174 58% 42%)',
            group: before?.group ?? 'intake',
            displayMode: before?.displayMode ?? 'filter_only',
            parentSlug: before?.parentSlug ?? undefined,
            showInSidebar: before?.showInSidebar ?? false,
            showInNestedTabs: before?.showInNestedTabs ?? false,
            sidebarOrder: before?.sidebarOrder ?? undefined,
            isTerminal: before?.isTerminal ?? false,
            isDefault: before?.isDefault ?? false,
            allowedTransitions: before?.allowedTransitions ?? [],
            bulkActions: (() => {
                const existingBulk = before?.bulkActions;
                return existingBulk?.length
                    ? existingBulk
                    : [
                        'status_change',
                        'print_selected',
                        'print_barcode',
                        'print_info',
                        'export',
                        'send_sms',
                        'set_followup',
                        'transfer',
                        'submit_pathao',
                        'submit_carrybee',
                        'courier_cancel',
                        'courier_unlink',
                    ];
            })(),
            showInGroupByStatus: before?.showInGroupByStatus ?? true,
        });
        return { value, label, created: !before };
    }
    async updateFormOption(organizationId, id, input) {
        const existing = await this.prisma.orderFormOption.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Option not found');
        if (existing.kind === 'district') {
            throw new common_1.BadRequestException('Districts are the fixed Bangladesh list');
        }
        const data = {};
        if (input.label !== undefined)
            data.label = input.label.trim();
        if (input.value !== undefined &&
            existing.kind !== 'default_courier_note' &&
            existing.kind !== 'default_shipping' &&
            existing.kind !== 'customer_create_source') {
            data.value = input.value.trim().replace(/\s+/g, '_').toLowerCase();
        }
        if (input.sortOrder !== undefined)
            data.sortOrder = input.sortOrder;
        if (input.isActive !== undefined)
            data.isActive = input.isActive;
        try {
            return await this.prisma.orderFormOption.update({
                where: { id },
                data,
            });
        }
        catch {
            throw new common_1.BadRequestException('Could not update option (duplicate value?)');
        }
    }
    async deleteFormOption(organizationId, id) {
        const existing = await this.prisma.orderFormOption.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Option not found');
        if (existing.kind === 'district') {
            throw new common_1.BadRequestException('Districts are the fixed Bangladesh list');
        }
        if (existing.kind === 'default_courier_note' ||
            existing.kind === 'default_shipping' ||
            existing.kind === 'customer_create_source') {
            throw new common_1.BadRequestException('Cannot delete this default setting');
        }
        if (existing.kind === 'source') {
            await this.clearCustomerCreateSourceIfMatches(organizationId, existing.value);
        }
        await this.prisma.orderFormOption.delete({ where: { id } });
        return { ok: true };
    }
    /**
     * Order IDs for the Follow-ups Due queue — same rules as list(`followUpDue`).
     * Open follow-ups scheduled today or earlier, linked to a non-deleted order.
     */
    /** Hold / follow-up due date: UTC date-only compared to Dhaka calendar day. */
    followUpDueOnOrBefore() {
        const BD_OFFSET_MS = 6 * 60 * 60 * 1000;
        const d = new Date(Date.now() + BD_OFFSET_MS);
        const todayYmd = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        const [y, m, day] = todayYmd.split('-').map((p) => Number.parseInt(p, 10));
        return new Date(Date.UTC(y, m - 1, day));
    }
    async resolveFollowUpDueOrderIds(organizationId) {
        const dueOnOrBefore = this.followUpDueOnOrBefore();
        // Join in SQL — avoid loading tens of thousands of follow-up IDs into JS
        // (that path OOM / bind-limit'd and 500'd status-counts on large tenants).
        const rows = await this.prisma.$queryRaw `
      SELECT o.id
      FROM "Followup" f
      INNER JOIN "Order" o
        ON o.id = f."orderId"
       AND o."organizationId" = f."organizationId"
      WHERE f."organizationId" = ${organizationId}
        AND f."orderId" IS NOT NULL
        AND f."scheduleDate" <= ${dueOnOrBefore}
        AND f.skipped = false
        AND f."followupStatus" NOT IN ('done', 'converted')
        AND o."deletedAt" IS NULL
    `;
        return rows.map((row) => row.id);
    }
    /** Sidebar follow-ups-due badge — single COUNT, no ID materialization. */
    async countFollowUpsDue(organizationId, opts = {}) {
        const dueOnOrBefore = this.followUpDueOnOrBefore();
        const filters = [
            client_1.Prisma.sql `f."organizationId" = ${organizationId}`,
            client_1.Prisma.sql `f."orderId" IS NOT NULL`,
            client_1.Prisma.sql `f."scheduleDate" <= ${dueOnOrBefore}`,
            client_1.Prisma.sql `f.skipped = false`,
            client_1.Prisma.sql `f."followupStatus" NOT IN ('done', 'converted')`,
            client_1.Prisma.sql `o."deletedAt" IS NULL`,
            client_1.Prisma.sql `o."organizationId" = ${organizationId}`,
        ];
        if (opts.visibleToUserId) {
            filters.push(client_1.Prisma.sql `(o."assignedUserId" = ${opts.visibleToUserId} OR o."logisticAssignedUserId" = ${opts.visibleToUserId})`);
        }
        if (opts.allowedStatuses) {
            const slugs = opts.allowedStatuses.length
                ? opts.allowedStatuses
                : ['__none__'];
            filters.push(client_1.Prisma.sql `o.status IN (${client_1.Prisma.join(slugs)})`);
        }
        const rows = await this.prisma.$queryRaw `
      SELECT COUNT(*)::bigint AS count
      FROM "Followup" f
      INNER JOIN "Order" o ON o.id = f."orderId"
      WHERE ${client_1.Prisma.join(filters, ' AND ')}
    `;
        return Number(rows[0]?.count ?? 0);
    }
    /**
     * Sidebar badge counts — always from live `Order` rows (same source as list pages).
     * Do not use `OrderDailyStat` here: bulk cancel/delete can leave that table stale and
     * the sidebar would disagree with "Orders in view".
     */
    async getNavStatusCounts(organizationId, opts = {}) {
        const cacheKey = JSON.stringify([
            organizationId,
            opts.visibleToUserId ?? '',
            opts.allowedStatuses ?? [],
        ]);
        const cached = navStatusCountCache.get(cacheKey);
        if (cached && Date.now() - cached.at < NAV_STATUS_COUNT_TTL_MS) {
            return cached.value;
        }
        const scope = opts.visibleToUserId
            ? (0, order_access_acl_1.assignedToUserWhere)(opts.visibleToUserId)
            : {};
        const statusScope = opts.allowedStatuses
            ? { status: { in: opts.allowedStatuses.length ? opts.allowedStatuses : ['__none__'] } }
            : {};
        const incompleteAllowed = !opts.allowedStatuses || opts.allowedStatuses.includes('incomplete');
        const [grouped, courierGrouped, incompleteGrouped, followupsDue] = await Promise.all([
            this.prisma.order.groupBy({
                by: ['status'],
                where: { organizationId, deletedAt: null, ...scope, ...statusScope },
                _count: { _all: true },
            }),
            this.prisma.order.groupBy({
                by: ['courierProvider', 'courierStatusSlug'],
                where: {
                    organizationId,
                    deletedAt: null,
                    courierProvider: { not: null },
                    courierStatusSlug: { not: null },
                    ...scope,
                    ...statusScope,
                },
                _count: { _all: true },
            }),
            incompleteAllowed
                ? this.prisma.order.groupBy({
                    by: ['incompleteReason'],
                    where: {
                        organizationId,
                        deletedAt: null,
                        status: 'incomplete',
                        ...scope,
                    },
                    _count: { _all: true },
                })
                : Promise.resolve([]),
            this.countFollowUpsDue(organizationId, opts).catch((error) => {
                this.logger.warn(`followupsDue count failed for org ${organizationId}: ${error instanceof Error ? error.message : String(error)}`);
                return 0;
            }),
        ]);
        const byStatus = {};
        for (const row of grouped) {
            byStatus[row.status] = row._count._all;
        }
        const byCourier = {};
        for (const row of courierGrouped) {
            if (!row.courierProvider || !row.courierStatusSlug)
                continue;
            byCourier[`${row.courierProvider}:${row.courierStatusSlug}`] =
                row._count._all;
        }
        const byIncompleteReason = {};
        for (const row of incompleteGrouped) {
            const reason = row.incompleteReason?.trim() || 'other';
            byIncompleteReason[reason] = (byIncompleteReason[reason] ?? 0) + row._count._all;
        }
        const value = { byStatus, byCourier, byIncompleteReason, followupsDue };
        navStatusCountCache.set(cacheKey, { at: Date.now(), value });
        return value;
    }
    /** Minimal row for per-order ACL checks (status + assignees). */
    /**
     * Statuses this user recently moved *to* from `fromStatus` (Activity history only).
     * No default chips — empty until the user has made at least one such change.
     */
    async getStatusTransitionShortcuts(organizationId, actorUserId, fromStatus, opts) {
        const from = fromStatus.trim().toLowerCase();
        if (!from) {
            throw new common_1.BadRequestException('fromStatus is required');
        }
        // Top-N frequent chips for quick access (product: show at most 6).
        const limit = Math.min(Math.max(opts?.limit ?? 6, 1), 6);
        const days = Math.min(Math.max(opts?.days ?? 90, 7), 365);
        const since = new Date(Date.now() - days * 86_400_000);
        const statuses = await this.orgOrderStatuses.listAll(organizationId);
        const fromConfig = statuses.find((s) => s.slug.trim().toLowerCase() === from);
        // Unknown from-status → nothing. Custom statuses often have empty
        // allowedTransitions; still show real history (custom → custom included).
        if (!fromConfig) {
            return { fromStatus: from, items: [] };
        }
        const labelBySlug = new Map(statuses.map((s) => [s.slug.trim().toLowerCase(), s.label]));
        const knownSlugs = new Set(labelBySlug.keys());
        const formatLabel = (status) => labelBySlug.get(status) ||
            status
                .split('_')
                .filter(Boolean)
                .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
                .join(' ');
        // Over-fetch then rank by personal history (any valid status this user used).
        const fetchLimit = Math.min(limit * 4, 48);
        const rows = await this.prisma.$queryRaw `
      SELECT
        lower(trim(split_part(split_part(a."description", ' · ', 1), ' → ', 2))) AS "toStatus",
        COUNT(*)::int AS count
      FROM "OrderActivity" a
      WHERE a."organizationId" = ${organizationId}
        AND a."actorUserId" = ${actorUserId}
        AND a."createdAt" >= ${since}
        AND a."label" LIKE 'Status changed to %'
        AND a."description" IS NOT NULL
        AND a."description" LIKE ${'%→%'}
        AND lower(trim(split_part(split_part(a."description", ' · ', 1), ' → ', 1))) = ${from}
        AND lower(trim(split_part(split_part(a."description", ' · ', 1), ' → ', 2))) <> ${from}
        AND lower(trim(split_part(split_part(a."description", ' · ', 1), ' → ', 2))) <> ''
      GROUP BY 1
      ORDER BY COUNT(*) DESC, 1 ASC
      LIMIT ${fetchLimit}
    `;
        const countByStatus = new Map();
        for (const row of rows) {
            const status = String(row.toStatus ?? '')
                .trim()
                .toLowerCase();
            const count = Number(row.count) || 0;
            if (!status || count < 1)
                continue;
            // Keep custom / any known slug the user actually moved to — do not require
            // allowedTransitions (status change itself allows any valid status).
            if (!knownSlugs.has(status))
                continue;
            countByStatus.set(status, count);
        }
        // Only statuses this user has actually moved to (no default chips).
        const items = [];
        for (const [status, count] of countByStatus) {
            if (items.length >= limit)
                break;
            items.push({ status, label: formatLabel(status), count });
        }
        return { fromStatus: from, items };
    }
    async findOrderAccessFacts(organizationId, idOrNumber) {
        return this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            select: {
                id: true,
                status: true,
                assignedUserId: true,
                logisticAssignedUserId: true,
            },
        });
    }
    async findOrdersAccessFacts(organizationId, ids) {
        return this.prisma.order.findMany({
            where: { organizationId, id: { in: ids } },
            select: {
                id: true,
                status: true,
                assignedUserId: true,
                logisticAssignedUserId: true,
            },
        });
    }
    /**
     * Schedule a callback: order → On Hold with follow-up date.
     * Hold workflow promotes to Hold Followup on the due date, and reverts to
     * Hold at Dhaka EOD if still unresolved. Due today/past → Hold Followup now.
     */
    async bulkSetFollowUp(organizationId, orderIds, followUpDate, actor, statusReason) {
        const ids = [...new Set(orderIds.map((id) => id.trim()).filter(Boolean))];
        if (ids.length === 0) {
            throw new common_1.BadRequestException('orderIds required');
        }
        const { noteLine } = this.parseFollowUpDateOrThrow(followUpDate);
        const holdReason = await this.resolveStatusReason(organizationId, 'hold', statusReason, true);
        const dueYmd = followUpDate.trim().slice(0, 10);
        const todayYmd = (0, order_hold_workflow_util_1.dhakaYmd)();
        const dueNow = dueYmd <= todayYmd;
        let successCount = 0;
        const errors = [];
        for (const orderId of ids) {
            const order = await this.prisma.order.findFirst({
                where: { id: orderId, organizationId, deletedAt: null },
                select: { id: true, status: true, notes: true },
            });
            if (!order)
                continue;
            try {
                if (order.status === 'hold') {
                    await this.upsertOrderFollowUpSchedule(organizationId, { id: order.id }, dueYmd, actor);
                    const notes = order.notes?.includes(noteLine)
                        ? order.notes
                        : order.notes
                            ? `${order.notes}\n${noteLine}`
                            : noteLine;
                    await this.prisma.order.update({
                        where: { id: order.id },
                        data: {
                            notes,
                            skipFollowup: false,
                            statusReason: holdReason?.value ?? null,
                            statusReasonLabel: holdReason?.label ?? null,
                            activities: {
                                create: {
                                    organizationId,
                                    type: 'note',
                                    label: 'Follow-up scheduled',
                                    description: holdReason
                                        ? `${noteLine} · ${holdReason.label}`
                                        : noteLine,
                                    actorUserId: actor.userId ?? null,
                                    actorName: actor.name ?? null,
                                },
                            },
                        },
                    });
                }
                else {
                    await this.updateStatus(organizationId, order.id, 'hold', actor, {
                        followUpDate: dueYmd,
                        statusReason: holdReason?.value,
                        requireStatusReason: true,
                    });
                }
                if (dueNow) {
                    const current = await this.prisma.order.findFirst({
                        where: { id: order.id, organizationId, deletedAt: null },
                        select: { status: true },
                    });
                    if (current?.status === 'hold') {
                        await this.updateStatus(organizationId, order.id, 'hold_followup', actor);
                    }
                }
                successCount += 1;
            }
            catch (e) {
                const msg = e instanceof Error ? e.message : 'Follow-up failed';
                if (errors.length < 5)
                    errors.push(msg);
            }
        }
        if (successCount > 0) {
            this.orderRealtime.publish(organizationId, { reason: 'status' });
        }
        const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
        return {
            successCount,
            failedCount: ids.length - successCount,
            message: dueNow
                ? `Set follow-up for ${successCount} order(s) (due today → Hold Followup).${detail}`
                : `Moved ${successCount} order(s) to On Hold with scheduled follow-up.${detail}`,
        };
    }
    assertHoldRequiresFollowUpDate(status, followUpDate) {
        if (status.trim().toLowerCase() !== 'hold')
            return;
        if (!followUpDate?.trim()) {
            throw new common_1.BadRequestException('followUpDate is required when status is Hold');
        }
    }
    async resolveStatusReason(organizationId, status, raw, required) {
        const kind = statusReasonKind(status);
        if (!kind)
            return null;
        const value = raw?.trim().toLowerCase() ?? '';
        if (!value) {
            if (!required)
                return null;
            throw new common_1.BadRequestException(kind === 'hold_reason'
                ? 'Select a hold reason'
                : 'Select a cancel reason');
        }
        await this.ensureFormOptions(organizationId);
        const row = await this.prisma.orderFormOption.findFirst({
            where: { organizationId, kind, value, isActive: true },
            select: { value: true, label: true },
        });
        if (!row) {
            throw new common_1.BadRequestException(kind === 'hold_reason'
                ? 'Select a valid hold reason'
                : 'Select a valid cancel reason');
        }
        return row;
    }
    parseFollowUpDateOrThrow(followUpDate) {
        const raw = followUpDate.trim();
        const parsed = new Date(raw);
        if (!raw || Number.isNaN(parsed.getTime())) {
            throw new common_1.BadRequestException('Valid followUpDate required (YYYY-MM-DD)');
        }
        return {
            scheduleDate: new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())),
            noteLine: `Follow-up due: ${raw.slice(0, 10)}`,
        };
    }
    async upsertOrderFollowUpSchedule(organizationId, order, followUpDate, actor) {
        const { scheduleDate, noteLine } = this.parseFollowUpDateOrThrow(followUpDate);
        const fullOrder = await this.prisma.order.findFirst({
            where: { organizationId, id: order.id },
            include: { lineItems: true },
        });
        if (!fullOrder)
            return;
        const existingFu = await this.prisma.followup.findFirst({
            where: { organizationId, orderId: fullOrder.id },
        });
        if (existingFu) {
            // Re-open if previously closed (re-hold after confirm/cancel is valid ops).
            await this.prisma.followup.update({
                where: { id: existingFu.id },
                data: {
                    scheduleDate,
                    skipped: false,
                    followupStatus: 'pending',
                    followupNotes: noteLine,
                },
            });
            if (fullOrder.customerId) {
                await this.prisma.customer.updateMany({
                    where: { id: fullOrder.customerId, organizationId },
                    data: { hasFollowUp: true, followUpDue: scheduleDate },
                });
            }
            return;
        }
        await this.followups.createFromOrder(organizationId, {
            orderId: fullOrder.id,
            orderNumber: fullOrder.orderNumber,
            customerName: fullOrder.customerName,
            phone: fullOrder.customerPhone,
            address: fullOrder.shippingAddress,
            district: fullOrder.district ?? undefined,
            area: fullOrder.shippingArea,
            source: fullOrder.source,
            assignedAgentName: fullOrder.assignedAgentName ?? undefined,
            customerNotes: fullOrder.customerNote ?? undefined,
            lineItems: fullOrder.lineItems.map((l) => ({
                productName: l.productName,
                quantity: l.quantity,
            })),
            skipFollowup: false,
            customerId: fullOrder.customerId ?? undefined,
        }, actor);
        await this.prisma.followup.updateMany({
            where: { organizationId, orderId: fullOrder.id },
            data: { scheduleDate, followupNotes: noteLine },
        });
    }
    async bulkAction(organizationId, payload, actor) {
        const ids = [
            ...new Set(payload.orderIds.map((id) => id.trim()).filter(Boolean)),
        ];
        if (ids.length === 0) {
            throw new common_1.BadRequestException('orderIds required');
        }
        if (payload.action === 'status_change') {
            const status = payload.status?.trim();
            if (!status)
                throw new common_1.BadRequestException('status required for status_change');
            const warehouseOverride = payload.fulfillmentWarehouseId?.trim() || undefined;
            if (warehouseOverride) {
                await this.assertActiveWarehouse(organizationId, warehouseOverride);
            }
            this.assertHoldRequiresFollowUpDate(status, payload.followUpDate);
            const bulkStatusReason = await this.resolveStatusReason(organizationId, status, payload.statusReason, true);
            let successCount = 0;
            let failedCount = 0;
            const errors = [];
            for (const orderId of ids) {
                try {
                    await this.updateStatus(organizationId, orderId, status, actor, {
                        fulfillmentWarehouseId: warehouseOverride,
                        followUpDate: payload.followUpDate,
                        statusReason: bulkStatusReason?.value,
                        requireStatusReason: true,
                    });
                    successCount += 1;
                }
                catch (e) {
                    failedCount += 1;
                    const msg = e instanceof Error ? e.message : 'Status update failed';
                    if (errors.length < 5)
                        errors.push(msg);
                }
            }
            const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
            clearNavStatusCountCache(organizationId);
            return {
                successCount,
                failedCount,
                message: `Updated status for ${successCount}/${ids.length} order(s).${detail}`,
            };
        }
        if (payload.action === 'transfer_employee') {
            const teamIds = this.normalizeTeamIds(payload.routingTeamIds);
            const multiIds = [
                ...new Set((payload.employeeUserIds ?? [])
                    .map((id) => id.trim())
                    .filter(Boolean)),
            ];
            if (payload.employeeUserId?.trim() &&
                !multiIds.includes(payload.employeeUserId.trim())) {
                multiIds.push(payload.employeeUserId.trim());
            }
            const mode = payload.assignmentMode
                ? this.normalizeRoutingMode(payload.assignmentMode)
                : multiIds.length > 0
                    ? 'specific_member'
                    : teamIds.length > 0
                        ? 'auto_split'
                        : null;
            // Legacy: single name/id → assign every order to that person.
            if (!mode &&
                (payload.employeeName?.trim() || payload.employeeUserId?.trim())) {
                const name = payload.employeeName?.trim() || null;
                const userId = payload.employeeUserId?.trim() || null;
                let successCount = 0;
                for (const orderId of ids) {
                    const existing = await this.prisma.order.findFirst({
                        where: { id: orderId, organizationId, deletedAt: null },
                        select: {
                            id: true,
                            assignedAgentName: true,
                            assignedUserId: true,
                        },
                    });
                    if (!existing)
                        continue;
                    const sameUser = userId && existing.assignedUserId === userId
                        ? true
                        : !userId &&
                            (existing.assignedAgentName ?? '') === (name ?? '');
                    if (sameUser) {
                        successCount += 1;
                        continue;
                    }
                    const prev = existing.assignedAgentName?.trim() ||
                        (existing.assignedUserId ? 'previous agent' : 'Unassigned');
                    const next = name?.trim() || 'Unassigned';
                    await this.prisma.order.update({
                        where: { id: existing.id },
                        data: {
                            assignedAgentName: name,
                            assignedUserId: userId,
                            activities: {
                                create: {
                                    organizationId,
                                    type: 'assigned',
                                    label: 'Assignee updated',
                                    description: `${prev} → ${next}`,
                                    actorUserId: actor.userId ?? null,
                                    actorName: actor.name ?? null,
                                },
                            },
                        },
                    });
                    successCount += 1;
                }
                this.orderRealtime.publish(organizationId, { reason: 'updated' });
                return {
                    successCount,
                    failedCount: ids.length - successCount,
                    message: `Assigned ${successCount} order(s)`,
                };
            }
            let pool = [];
            if (mode === 'auto_split') {
                if (teamIds.length === 0) {
                    throw new common_1.BadRequestException('Select at least one team for auto split');
                }
                pool = await this.resolveTeamMemberPool(organizationId, teamIds);
                if (pool.length === 0) {
                    throw new common_1.BadRequestException('No active members in the selected team(s)');
                }
            }
            else if (mode === 'specific_member') {
                if (multiIds.length === 0) {
                    throw new common_1.BadRequestException('Select at least one member');
                }
                const users = await this.prisma.user.findMany({
                    where: {
                        organizationId,
                        id: { in: multiIds },
                        status: 'active',
                    },
                    select: { id: true, name: true, teamId: true },
                });
                const byId = new Map(users.map((u) => [u.id, u]));
                pool = multiIds
                    .map((id) => byId.get(id))
                    .filter((u) => Boolean(u));
                if (pool.length === 0) {
                    throw new common_1.BadRequestException('No active members selected');
                }
            }
            else {
                throw new common_1.BadRequestException('Select teams (auto split) or members to transfer');
            }
            const loadMemo = new Map();
            let successCount = 0;
            for (const orderId of ids) {
                const existing = await this.prisma.order.findFirst({
                    where: { id: orderId, organizationId, deletedAt: null },
                    select: {
                        id: true,
                        assignedAgentName: true,
                        assignedUserId: true,
                    },
                });
                if (!existing)
                    continue;
                const pick = pool.length === 1
                    ? { userId: pool[0].id, userName: pool[0].name }
                    : await this.resolveLeastLoadUser(organizationId, 'order', pool, loadMemo);
                if (!pick)
                    continue;
                loadMemo.set(pick.userId, (loadMemo.get(pick.userId) ?? 0) + 1);
                if (existing.assignedUserId === pick.userId) {
                    successCount += 1;
                    continue;
                }
                const prev = existing.assignedAgentName?.trim() ||
                    (existing.assignedUserId ? 'previous agent' : 'Unassigned');
                await this.prisma.order.update({
                    where: { id: existing.id },
                    data: {
                        assignedAgentName: pick.userName,
                        assignedUserId: pick.userId,
                        activities: {
                            create: {
                                organizationId,
                                type: 'assigned',
                                label: 'Assignee updated',
                                description: `${prev} → ${pick.userName}`,
                                actorUserId: actor.userId ?? null,
                                actorName: actor.name ?? null,
                            },
                        },
                    },
                });
                successCount += 1;
            }
            this.orderRealtime.publish(organizationId, { reason: 'updated' });
            const splitHint = pool.length > 1
                ? ` · split across ${pool.length} member(s)`
                : ` · ${pool[0]?.name ?? 'member'}`;
            return {
                successCount,
                failedCount: ids.length - successCount,
                message: `Assigned ${successCount} order(s)${splitHint}`,
            };
        }
        if (payload.action === 'courier_submit') {
            const courier = (payload.courier ?? '').trim().toLowerCase();
            if (courier !== 'pathao' && courier !== 'carrybee') {
                throw new common_1.BadRequestException('Bulk courier submit supports pathao or carrybee only');
            }
            const warehouseId = payload.fulfillmentWarehouseId?.trim() ||
                (await this.inventory.ensureDefaultWarehouseId(organizationId));
            await this.assertActiveWarehouse(organizationId, warehouseId);
            let successCount = 0;
            let failedCount = 0;
            const errors = [];
            const loadMemo = new Map();
            for (const orderId of ids) {
                try {
                    const existing = await this.prisma.order.findFirst({
                        where: { id: orderId, organizationId, deletedAt: null },
                        select: {
                            id: true,
                            fulfillmentWarehouseId: true,
                            stockDeductedAt: true,
                        },
                    });
                    if (!existing) {
                        throw new common_1.NotFoundException('Order not found');
                    }
                    if (!existing.stockDeductedAt &&
                        existing.fulfillmentWarehouseId !== warehouseId) {
                        await this.prisma.order.update({
                            where: { id: existing.id },
                            data: { fulfillmentWarehouseId: warehouseId },
                        });
                    }
                    else if (existing.stockDeductedAt &&
                        existing.fulfillmentWarehouseId &&
                        existing.fulfillmentWarehouseId !== warehouseId) {
                        throw new common_1.BadRequestException('Cannot change fulfillment warehouse after stock was deducted');
                    }
                    else if (!existing.fulfillmentWarehouseId &&
                        !existing.stockDeductedAt) {
                        await this.prisma.order.update({
                            where: { id: existing.id },
                            data: { fulfillmentWarehouseId: warehouseId },
                        });
                    }
                    const hasRoutingOverride = Boolean(payload.assignmentMode ||
                        (payload.routingTeamIds && payload.routingTeamIds.length > 0) ||
                        payload.routingUserId?.trim());
                    const courierOverride = hasRoutingOverride
                        ? {
                            mode: payload.assignmentMode,
                            teamIds: payload.routingTeamIds && payload.routingTeamIds.length > 0
                                ? payload.routingTeamIds
                                : undefined,
                            assigneeUserId: payload.routingUserId,
                        }
                        : undefined;
                    if (courier === 'pathao') {
                        await this.bookWithPathao(organizationId, orderId, actor, courierOverride, loadMemo);
                    }
                    else {
                        await this.bookWithCarrybee(organizationId, orderId, actor, courierOverride, loadMemo);
                    }
                    successCount += 1;
                }
                catch (e) {
                    failedCount += 1;
                    const msg = e instanceof Error ? e.message : 'Book failed';
                    if (errors.length < 5)
                        errors.push(msg);
                }
            }
            const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
            return {
                successCount,
                failedCount,
                message: `Booked ${successCount}/${ids.length} via ${courier}.${detail}`,
            };
        }
        if (payload.action === 'update_courier_status') {
            let successCount = 0;
            let failedCount = 0;
            const errors = [];
            for (const orderId of ids) {
                const existing = await this.prisma.order.findFirst({
                    where: { id: orderId, organizationId, deletedAt: null },
                    select: {
                        id: true,
                        courierProvider: true,
                        courierConsignmentId: true,
                    },
                });
                if (!existing?.courierConsignmentId || !existing.courierProvider) {
                    failedCount += 1;
                    if (errors.length < 5)
                        errors.push('No courier booking to sync');
                    continue;
                }
                try {
                    const provider = existing.courierProvider.toLowerCase();
                    if (provider === 'pathao') {
                        await this.syncPathaoStatus(organizationId, existing.id);
                    }
                    else if (provider === 'carrybee') {
                        await this.syncCarrybeeStatus(organizationId, existing.id);
                    }
                    else {
                        failedCount += 1;
                        if (errors.length < 5) {
                            errors.push(`Unsupported courier: ${existing.courierProvider}`);
                        }
                        continue;
                    }
                    successCount += 1;
                }
                catch (e) {
                    failedCount += 1;
                    const msg = e instanceof Error ? e.message : 'Sync failed';
                    if (errors.length < 5)
                        errors.push(msg);
                }
            }
            const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
            return {
                successCount,
                failedCount,
                message: `Synced courier status for ${successCount}/${ids.length} order(s).${detail}`,
            };
        }
        if (payload.action === 'courier_cancel') {
            let successCount = 0;
            let failedCount = 0;
            const errors = [];
            for (const orderId of ids) {
                try {
                    await this.cancelCourierShipment(organizationId, orderId, actor);
                    successCount += 1;
                }
                catch (e) {
                    failedCount += 1;
                    const msg = e instanceof Error ? e.message : 'Courier cancel failed';
                    if (errors.length < 5)
                        errors.push(msg);
                }
            }
            const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
            return {
                successCount,
                failedCount,
                message: `Cancelled courier on ${successCount}/${ids.length} order(s).${detail}`,
            };
        }
        if (payload.action === 'courier_unlink') {
            let successCount = 0;
            let skippedCount = 0;
            let failedCount = 0;
            const errors = [];
            for (const orderId of ids) {
                try {
                    await this.unlinkCourierShipment(organizationId, orderId, actor, {
                        confirmRemoteCancelled: Boolean(payload.confirmRemoteCancelled),
                    });
                    successCount += 1;
                }
                catch (e) {
                    const existing = await this.prisma.order.findFirst({
                        where: { id: orderId, organizationId, deletedAt: null },
                        select: {
                            courierProvider: true,
                            courierConsignmentId: true,
                            courierTrackingCode: true,
                        },
                    });
                    const hadLink = Boolean(existing?.courierProvider ||
                        existing?.courierConsignmentId ||
                        existing?.courierTrackingCode);
                    if (!existing || !hadLink) {
                        skippedCount += 1;
                        continue;
                    }
                    failedCount += 1;
                    const msg = e instanceof Error ? e.message : 'Unlink failed';
                    if (errors.length < 5)
                        errors.push(msg);
                }
            }
            const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
            return {
                successCount,
                failedCount,
                message: `Unlinked courier on ${successCount} order(s)${skippedCount ? `, skipped ${skippedCount}` : ''}${failedCount ? `, failed ${failedCount}` : ''}.${detail}`,
            };
        }
        if (payload.action === 'delete') {
            let successCount = 0;
            let failedCount = 0;
            const errors = [];
            for (const orderId of ids) {
                try {
                    await this.softDelete(organizationId, orderId, actor);
                    successCount += 1;
                }
                catch (e) {
                    failedCount += 1;
                    const msg = e instanceof Error ? e.message : 'Delete failed';
                    if (errors.length < 5)
                        errors.push(msg);
                }
            }
            const detail = errors.length ? ` Examples: ${errors.join(' · ')}` : '';
            clearNavStatusCountCache(organizationId);
            return {
                successCount,
                failedCount,
                message: `Moved ${successCount}/${ids.length} order(s) to the recycle bin.${detail}`,
            };
        }
        throw new common_1.BadRequestException(`Bulk action "${payload.action}" is not implemented yet`);
    }
    async list(organizationId, query) {
        const where = await this.buildListWhere(organizationId, query);
        return this.listPage(organizationId, query, where);
    }
    /** Incomplete itself, plus statuses the org parked under Incomplete. */
    async statusesHiddenFromAllOrders(organizationId) {
        const settings = await (0, incomplete_settings_1.readIncompleteSettings)(this.prisma, organizationId);
        return [
            ...new Set([types_1.INCOMPLETE_ORDER_STATUS, ...settings.underIncompleteSlugs]),
        ];
    }
    /** Shared by the list and its summaries so the numbers always match the rows. */
    async buildListWhere(organizationId, query) {
        const where = { organizationId, deletedAt: null };
        const andFilters = [];
        // Incomplete, plus any status the org marked as under Incomplete, stays out of All Orders.
        const hiddenFromAll = await this.statusesHiddenFromAllOrders(organizationId);
        if (query.status) {
            if (query.excludeStatus) {
                andFilters.push({
                    status: { notIn: [...new Set([query.status, ...hiddenFromAll])] },
                });
            }
            else {
                where.status = query.status;
            }
        }
        else if (query.allowedStatusSlugs?.length) {
            const allowed = query.allowedStatusSlugs.filter((s) => !hiddenFromAll.includes(s));
            where.status = { in: allowed.length ? allowed : ['__none__'] };
        }
        else if (query.allowedStatusSlugs &&
            query.allowedStatusSlugs.length === 0) {
            // Restricted role with empty allow-list → no rows
            where.status = { in: ['__none__'] };
        }
        else {
            where.status = { notIn: hiddenFromAll };
        }
        if (query.status === types_1.INCOMPLETE_ORDER_STATUS &&
            !query.excludeStatus &&
            query.incompleteReason?.trim()) {
            where.incompleteReason = query.incompleteReason.trim();
        }
        if (query.source) {
            if (query.excludeSource) {
                andFilters.push({ source: { not: query.source } });
            }
            else {
                where.source = query.source;
            }
        }
        const websiteStoreIds = parseIdList(query.websiteStoreIds);
        if (websiteStoreIds.length)
            where.websiteStoreId = { in: websiteStoreIds };
        const utmColumn = utmFilterColumn(query.utmProperty);
        const utmValue = query.utmValue?.trim();
        if (utmColumn && utmValue) {
            where[utmColumn] = { equals: utmValue, mode: 'insensitive' };
        }
        if (query.recoveredFromIncomplete) {
            andFilters.push(RECOVERED_FROM_INCOMPLETE_WHERE);
        }
        if (query.paymentStatus)
            where.paymentStatus = query.paymentStatus;
        if (query.district?.trim()) {
            const d = query.district.trim();
            const districtMatch = {
                OR: (0, address_location_1.addressFieldMatches)(['district', 'shippingArea', 'shippingAddress'], (0, address_location_1.needlesForDistrict)(d)),
            };
            if (query.excludeDistrict) {
                andFilters.push({ NOT: districtMatch });
            }
            else {
                andFilters.push(districtMatch);
            }
        }
        if (query.employee?.trim() === types_1.UNASSIGNED_EMPLOYEE_FILTER) {
            andFilters.push({
                OR: [{ assignedAgentName: null }, { assignedAgentName: '' }],
            });
        }
        else if (query.employee?.trim()) {
            where.assignedAgentName = query.employee.trim();
        }
        if (query.courierStatusSlug)
            where.courierStatusSlug = query.courierStatusSlug;
        if (query.courier === 'unbooked') {
            where.courierProvider = null;
        }
        else if (query.courier === 'pathao' || query.courier === 'carrybee') {
            if (query.excludeCourier) {
                andFilters.push({
                    OR: [
                        { courierProvider: { not: query.courier } },
                        { courierProvider: null },
                    ],
                });
            }
            else {
                where.courierProvider = query.courier;
            }
        }
        else if (query.courier?.trim()) {
            if (query.excludeCourier) {
                andFilters.push({
                    OR: [
                        { courierProvider: { not: query.courier.trim() } },
                        { courierProvider: null },
                    ],
                });
            }
            else {
                where.courierProvider = query.courier.trim();
            }
        }
        if (query.productId?.trim()) {
            andFilters.push({
                lineItems: { some: { productId: query.productId.trim() } },
            });
        }
        else if (query.product?.trim()) {
            andFilters.push({
                lineItems: {
                    some: {
                        productName: {
                            contains: query.product.trim(),
                            mode: 'insensitive',
                        },
                    },
                },
            });
        }
        if (query.amountMin != null || query.amountMax != null) {
            const amount = {};
            if (query.amountMin != null)
                amount.gte = query.amountMin;
            if (query.amountMax != null)
                amount.lte = query.amountMax;
            where.amount = amount;
        }
        if (query.pathaoCity?.trim()) {
            andFilters.push({
                OR: (0, address_location_1.addressFieldMatches)(['pathaoCity', 'district', 'shippingAddress', 'shippingArea'], (0, address_location_1.needlesForCity)(query.pathaoCity.trim())),
            });
        }
        if (query.pathaoZone?.trim()) {
            andFilters.push({
                OR: (0, address_location_1.addressFieldMatches)(['pathaoZone', 'pathaoArea', 'shippingAddress', 'shippingArea'], (0, address_location_1.needlesForZone)(query.pathaoZone.trim())),
            });
        }
        if (query.noteStatus === 'has_note') {
            andFilters.push({
                notes: { not: null },
                NOT: { notes: '' },
            });
        }
        else if (query.noteStatus === 'no_note') {
            andFilters.push({
                OR: [{ notes: null }, { notes: '' }],
            });
        }
        const createdWindows = dailyWindowsFor(query.dateRange, query.dateFrom, query.dateTo, query.createdTimeFrom, query.createdTimeTo);
        const createdAtFilter = createdWindows
            ? createdWindows[0]
            : resolveCreatedAtFilter(query.dateRange, query.dateFrom, query.dateTo, query.tz, query.createdTimeFrom, query.createdTimeTo);
        if (createdWindows) {
            andFilters.push({ OR: createdWindows.map((window) => ({ createdAt: window })) });
        }
        else if (createdAtFilter) {
            where.createdAt = createdAtFilter;
        }
        const courierWindows = dailyWindowsFor(query.courierDateRange, query.courierDateFrom, query.courierDateTo, query.courierTimeFrom, query.courierTimeTo);
        if (courierWindows) {
            andFilters.push({ OR: courierWindows.map((window) => ({ courierBookedAt: window })) });
        }
        else {
            const courierBookedFilter = resolveCreatedAtFilter(query.courierDateRange, query.courierDateFrom, query.courierDateTo, query.tz);
            if (courierBookedFilter)
                where.courierBookedAt = courierBookedFilter;
        }
        if (query.followUpDue === true) {
            const dueOrderIds = await this.resolveFollowUpDueOrderIds(organizationId);
            where.id = { in: dueOrderIds.length > 0 ? dueOrderIds : ['__none__'] };
        }
        if (query.repeatCustomer === true || query.repeatCustomer === false) {
            const start = createdAtFilter?.gte;
            if (start) {
                const prior = await this.prisma.order.findMany({
                    where: {
                        organizationId,
                        deletedAt: null,
                        status: { not: types_1.INCOMPLETE_ORDER_STATUS },
                        createdAt: { lt: start },
                    },
                    distinct: ['customerPhone'],
                    select: { customerPhone: true },
                });
                const phones = prior
                    .map((row) => row.customerPhone.trim())
                    .filter(Boolean);
                if (query.repeatCustomer === true) {
                    andFilters.push({
                        customerPhone: { in: phones.length ? phones : ['__none__'] },
                    });
                }
                else {
                    andFilters.push({
                        AND: [
                            { customerPhone: { not: '' } },
                            ...(phones.length
                                ? [{ customerPhone: { notIn: phones } }]
                                : []),
                        ],
                    });
                }
            }
        }
        if (query.courierSubmitFailed === true) {
            andFilters.push((0, order_status_chart_service_1.courierSubmitFailedWhere)());
        }
        else if (query.courierSubmitFailed === false) {
            andFilters.push({ NOT: (0, order_status_chart_service_1.courierSubmitFailedWhere)() });
        }
        if (query.outcome) {
            const statuses = await this.prisma.orgOrderStatus.findMany({
                where: { organizationId },
                select: { slug: true, isTerminal: true },
            });
            const slugs = statuses
                .filter((status) => {
                const bucket = (0, order_status_chart_service_1.outcomeBucket)(status.slug);
                if (query.outcome === 'returned')
                    return bucket === 'returned';
                if (query.outcome === 'cancelled')
                    return bucket === 'cancelled';
                return (0, order_status_chart_service_1.isSuccessStatus)(status.slug, status.isTerminal);
            })
                .map((status) => status.slug);
            andFilters.push({
                status: { in: slugs.length ? slugs : ['__none__'] },
            });
        }
        const staleHours = Number(query.staleHours ?? 0);
        if (staleHours > 0) {
            where.updatedAt = {
                lte: new Date(Date.now() - staleHours * 60 * 60 * 1000),
            };
            if (!query.status) {
                const terminals = await this.prisma.orgOrderStatus.findMany({
                    where: { organizationId, isTerminal: true },
                    select: { slug: true },
                });
                andFilters.push({
                    status: {
                        notIn: [
                            types_1.INCOMPLETE_ORDER_STATUS,
                            ...terminals.map((row) => row.slug),
                        ],
                    },
                });
            }
        }
        if (query.search?.trim()) {
            const q = query.search.trim();
            andFilters.push({
                OR: [
                    { orderNumber: { contains: q, mode: 'insensitive' } },
                    { customerName: { contains: q, mode: 'insensitive' } },
                    { customerPhone: { contains: q } },
                ],
            });
        }
        if (query.visibleToUserId) {
            andFilters.push((0, order_access_acl_1.assignedToUserWhere)(query.visibleToUserId));
        }
        if (andFilters.length > 0) {
            where.AND = andFilters;
        }
        return where;
    }
    async listPage(organizationId, query, where) {
        const page = query.page ?? 1;
        const pageSize = (0, pagination_1.clampPageSize)(query.pageSize, 20);
        // Incomplete queue: newest activity (updatedAt) first so a lead that page-visits
        // again rises to the top. Pending/confirm and other queues keep createdAt.
        const incompleteQueue = query.status === types_1.INCOMPLETE_ORDER_STATUS && !query.excludeStatus;
        const orderBy = resolveOrderListSort(query.sortBy, query.sortDir, {
            incompleteQueue,
        });
        const part = query.part;
        if (part === 'summary') {
            const [total, moneyAgg, purchaseAmount] = await Promise.all([
                this.prisma.order.count({ where }),
                this.prisma.order.aggregate({
                    where,
                    _sum: {
                        amount: true,
                        subtotal: true,
                        deliveryCharge: true,
                        discount: true,
                        paidAmount: true,
                        courierChargedToMe: true,
                    },
                }),
                this.sumPurchaseAmountForOrders(organizationId, where),
            ]);
            return {
                items: [],
                page,
                pageSize,
                total,
                summary: {
                    count: total,
                    totalAmount: moneyAgg._sum.amount ?? 0,
                    productTotal: moneyAgg._sum.subtotal ?? 0,
                    shippingCollected: moneyAgg._sum.deliveryCharge ?? 0,
                    discountTotal: moneyAgg._sum.discount ?? 0,
                    paidTotal: moneyAgg._sum.paidAmount ?? 0,
                    courierChargeTotal: moneyAgg._sum.courierChargedToMe ?? 0,
                    purchaseAmount,
                },
            };
        }
        const rowsOnly = part === 'rows';
        const [total, rows, moneyAgg, purchaseAmount] = await Promise.all([
            this.prisma.order.count({ where }),
            this.prisma.order.findMany({
                where,
                orderBy,
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: {
                    lineItems: { orderBy: { createdAt: 'asc' } },
                    fulfillmentWarehouse: { select: { id: true, name: true } },
                },
            }),
            rowsOnly
                ? Promise.resolve({
                    _sum: {
                        amount: 0,
                        subtotal: 0,
                        deliveryCharge: 0,
                        discount: 0,
                        paidAmount: 0,
                        courierChargedToMe: 0,
                    },
                })
                : this.prisma.order.aggregate({
                    where,
                    _sum: {
                        amount: true,
                        subtotal: true,
                        deliveryCharge: true,
                        discount: true,
                        paidAmount: true,
                        courierChargedToMe: true,
                    },
                }),
            rowsOnly
                ? Promise.resolve(0)
                : this.sumPurchaseAmountForOrders(organizationId, where),
        ]);
        const productIds = [
            ...new Set(rows
                .flatMap((r) => r.lineItems.map((l) => l.productId))
                .filter((id) => Boolean(id))),
        ];
        const productImages = productIds.length > 0
            ? await this.prisma.product.findMany({
                where: { organizationId, id: { in: productIds } },
                select: { id: true, imageUrl: true },
            })
            : [];
        const imageByProductId = new Map(productImages.map((p) => [p.id, p.imageUrl ?? undefined]));
        const phones = [
            ...new Set(rows.map((r) => r.customerPhone).filter((p) => Boolean(p?.trim()))),
        ];
        const needsOrderHints = rows.some((r) => r.status === types_1.INCOMPLETE_ORDER_STATUS ||
            Boolean(r.incompleteAt));
        const incompleteSettings = needsOrderHints
            ? await (0, incomplete_settings_1.readIncompleteSettings)(this.prisma, organizationId)
            : null;
        const [courierByPhone, shopByPhone, orderHintsByPhone] = await Promise.all([
            this.courierPhoneHistory.loadCachedStatsByPhones(organizationId, phones),
            this.loadShopCourierByPhones(organizationId, phones),
            needsOrderHints && incompleteSettings
                ? this.loadCustomerOrderHintsByPhones(organizationId, phones, incompleteSettings.excludeStatusSlugs)
                : Promise.resolve(new Map()),
        ]);
        // Cache-only on list — no background BD Courier warm (protects API quota).
        const notConversionSlugs = new Set((incompleteSettings?.excludeStatusSlugs ?? []).map((s) => s.trim().toLowerCase()));
        const orderIds = rows.map((r) => r.id);
        const [followups, followUpActivities] = await Promise.all([
            orderIds.length
                ? this.prisma.followup.findMany({
                    where: { organizationId, orderId: { in: orderIds } },
                    select: { orderId: true, scheduleDate: true },
                })
                : Promise.resolve([]),
            orderIds.length
                ? this.prisma.orderActivity.findMany({
                    where: {
                        organizationId,
                        orderId: { in: orderIds },
                        label: 'Follow-up scheduled',
                    },
                    orderBy: { createdAt: 'desc' },
                    select: { orderId: true, createdAt: true },
                })
                : Promise.resolve([]),
        ]);
        const followUpDueByOrderId = new Map();
        for (const fu of followups) {
            if (!fu.orderId || !fu.scheduleDate)
                continue;
            followUpDueByOrderId.set(fu.orderId, fu.scheduleDate.toISOString());
        }
        const followUpSetByOrderId = new Map();
        for (const act of followUpActivities) {
            if (followUpSetByOrderId.has(act.orderId))
                continue;
            followUpSetByOrderId.set(act.orderId, act.createdAt.toISOString());
        }
        const listUserIds = [];
        const listTeamIds = [];
        for (const row of rows) {
            listUserIds.push(row.assignedUserId, row
                .logisticAssignedUserId, row.orderCreditUserId);
            const credits = this.readIncentiveEventCredits(row.incentiveEventCredits);
            for (const credit of credits ?? []) {
                listUserIds.push(credit.userId);
                listTeamIds.push(credit.teamId);
            }
            const touches = row.employeeTouches;
            if (Array.isArray(touches)) {
                for (const touch of touches) {
                    listUserIds.push(touch.userId);
                    listTeamIds.push(touch.teamId);
                }
            }
        }
        const [teamByUserId, teamNameById] = await Promise.all([
            this.resolveUserTeamMap(organizationId, listUserIds),
            this.resolveTeamNameById(organizationId, listTeamIds),
        ]);
        const items = rows.map((row) => {
            const hint = orderHintsByPhone.get(row.customerPhone);
            const statusSlug = row.status.trim().toLowerCase();
            const incompleteAt = row.incompleteAt;
            const isNotConversion = Boolean(incompleteAt) && notConversionSlugs.has(statusSlug);
            return this.toListItem(row, imageByProductId, courierByPhone.get(row.customerPhone), {
                followUpDueAt: followUpDueByOrderId.get(row.id),
                followUpSetAt: followUpSetByOrderId.get(row.id),
            }, shopByPhone.get(row.customerPhone), teamByUserId, teamNameById, {
                lastOrderedAt: hint?.lastOrderedAt,
                notConversionStatus: isNotConversion
                    ? statusSlug
                    : hint?.notConversionStatus,
                isNotConversion: isNotConversion || undefined,
            });
        });
        const totalAmount = moneyAgg._sum.amount ?? 0;
        return {
            items,
            page,
            pageSize,
            total,
            summary: {
                count: total,
                totalAmount,
                productTotal: moneyAgg._sum.subtotal ?? 0,
                shippingCollected: moneyAgg._sum.deliveryCharge ?? 0,
                discountTotal: moneyAgg._sum.discount ?? 0,
                paidTotal: moneyAgg._sum.paidAmount ?? 0,
                courierChargeTotal: moneyAgg._sum.courierChargedToMe ?? 0,
                purchaseAmount,
            },
        };
    }
    /**
     * Estimated COGS for filtered orders: line qty × variant.costPrice.
     * Uses current catalog cost (last purchase/production approve), not historical lot cost.
     */
    async sumPurchaseAmountForOrders(organizationId, orderWhere) {
        const grouped = await this.prisma.orderItem.groupBy({
            by: ['variantId'],
            where: {
                organizationId,
                order: orderWhere,
                variantId: { not: null },
            },
            _sum: { quantity: true },
        });
        if (grouped.length === 0)
            return 0;
        const variantIds = grouped
            .map((row) => row.variantId)
            .filter((id) => Boolean(id));
        if (variantIds.length === 0)
            return 0;
        const variants = await this.prisma.productVariant.findMany({
            where: { organizationId, id: { in: variantIds } },
            select: { id: true, costPrice: true },
        });
        const costByVariant = new Map(variants.map((v) => [
            v.id,
            v.costPrice == null ? 0 : Number(v.costPrice),
        ]));
        let sum = 0;
        for (const row of grouped) {
            if (!row.variantId)
                continue;
            const unit = costByVariant.get(row.variantId) ?? 0;
            if (!Number.isFinite(unit) || unit <= 0)
                continue;
            sum += (row._sum.quantity ?? 0) * unit;
        }
        return Math.round(sum * 100) / 100;
    }
    /**
     * Per-assignee breakdown of exactly the orders the list filters select.
     * `self` narrows to the caller's own orders (members without team view).
     */
    async agentSummary(organizationId, query) {
        const groupBy = query.groupBy === 'logistic' ? 'logistic' : 'sales';
        const listWhere = (await this.buildListWhere(organizationId, query));
        const ownOrders = query.self
            ? groupBy === 'logistic'
                ? {
                    OR: [
                        { logisticAssignedUserId: query.self.userId },
                        { logisticAssignedAgentName: query.self.name },
                    ],
                }
                : {
                    OR: [
                        { assignedUserId: query.self.userId },
                        { assignedAgentName: query.self.name },
                    ],
                }
            : undefined;
        const where = ownOrders
            ? { AND: [listWhere, ownOrders] }
            : listWhere;
        const [groups, flagged, statusConfigs] = await Promise.all([
            this.prisma.order.groupBy({
                by: ['assignedAgentName', 'logisticAssignedAgentName', 'status'],
                where,
                _count: { _all: true },
                _sum: { amount: true, deliveryCharge: true },
            }),
            this.prisma.order.findMany({
                where: {
                    AND: [
                        where,
                        {
                            OR: [
                                { incentiveFlags: { path: ['upsell'], equals: true } },
                                { incentiveFlags: { path: ['crossSell'], equals: true } },
                            ],
                        },
                    ],
                },
                select: {
                    assignedAgentName: true,
                    logisticAssignedAgentName: true,
                    amount: true,
                    incentiveFlags: true,
                    inboundOriginalSnapshot: true,
                },
            }),
            this.orgOrderStatuses.listAll(organizationId),
        ]);
        const pickName = (row) => (groupBy === 'logistic'
            ? row.logisticAssignedAgentName
            : row.assignedAgentName)?.trim() || '';
        const rows = new Map();
        const rowFor = (key) => {
            let row = rows.get(key);
            if (!row) {
                row = emptyAgentSummaryRow(key || null);
                rows.set(key, row);
            }
            return row;
        };
        for (const group of groups) {
            addAgentSummaryOrders(rowFor(pickName(group)), group.status, group._count._all, group._sum.amount ?? 0, group._sum.deliveryCharge ?? 0);
        }
        for (const order of flagged) {
            const flags = order.incentiveFlags;
            const snapshot = order.inboundOriginalSnapshot;
            const row = rowFor(pickName(order));
            if (flags?.upsell)
                row.upsellCount += 1;
            if (flags?.crossSell)
                row.crossSellCount += 1;
            const original = Number(snapshot?.amount);
            if (Number.isFinite(original))
                row.addedValue += Math.max(0, order.amount - original);
        }
        const sortedRows = [...rows.values()].sort((a, b) => {
            if (!a.agentName !== !b.agentName)
                return a.agentName ? -1 : 1;
            return (b.orders - a.orders ||
                (a.agentName ?? '').localeCompare(b.agentName ?? ''));
        });
        const totals = emptyAgentSummaryRow(null);
        for (const row of sortedRows)
            mergeAgentSummaryRow(totals, row);
        const known = new Set(statusConfigs.map((s) => s.slug));
        const statuses = [
            ...statusConfigs
                .filter((s) => totals.byStatus[s.slug])
                .map((s) => ({
                slug: s.slug,
                label: s.label,
                color: s.color || undefined,
            })),
            ...Object.keys(totals.byStatus)
                .filter((slug) => !known.has(slug))
                .map((slug) => ({ slug, label: slug })),
        ];
        return {
            groupBy,
            scope: query.self ? 'self' : 'team',
            statuses,
            rows: sortedRows,
            totals,
        };
    }
    async getByOrderNumber(organizationId, orderNumber) {
        const row = await this.prisma.order.findFirst({
            where: { organizationId, orderNumber, deletedAt: null },
            include: {
                lineItems: { orderBy: { createdAt: 'asc' } },
                fulfillmentWarehouse: { select: { id: true, name: true } },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Order not found');
        return this.toDetailEnriched(organizationId, {
            ...row,
            activities: [],
        });
    }
    async getById(organizationId, id) {
        const row = await this.prisma.order.findFirst({
            where: { organizationId, id, deletedAt: null },
            include: {
                lineItems: { orderBy: { createdAt: 'asc' } },
                fulfillmentWarehouse: { select: { id: true, name: true } },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Order not found');
        return this.toDetailEnriched(organizationId, {
            ...row,
            activities: [],
        });
    }
    /** Accepts cuid id, ORD-… numbers, or plain numeric numbers like 000001. */
    async getByIdOrNumber(organizationId, idOrNumber) {
        const key = idOrNumber.trim();
        if (!key)
            throw new common_1.NotFoundException('Order not found');
        if (key.startsWith('ORD-')) {
            return this.getByOrderNumber(organizationId, key);
        }
        try {
            return await this.getById(organizationId, key);
        }
        catch (error) {
            if (!(error instanceof common_1.NotFoundException))
                throw error;
            return this.getByOrderNumber(organizationId, key);
        }
    }
    /**
     * Staff-visible Activity page (newest first). Skips website/system noise.
     * `before` = createdAt of the last item already shown (ISO).
     */
    async listTimeline(organizationId, idOrNumber, opts) {
        const orderId = opts?.orderId ??
            (await this.findOrderAccessFacts(organizationId, idOrNumber))?.id;
        if (!orderId)
            throw new common_1.NotFoundException('Order not found');
        const limit = Math.min(Math.max(opts?.limit ?? 5, 1), 50);
        let beforeDate;
        if (opts?.before) {
            const parsed = new Date(opts.before);
            if (!Number.isNaN(parsed.getTime()))
                beforeDate = parsed;
        }
        const mapped = [];
        let cursor = beforeDate;
        let exhausted = false;
        while (mapped.length < limit + 1 && !exhausted) {
            const batch = await this.prisma.orderActivity.findMany({
                where: {
                    organizationId,
                    orderId,
                    ...(cursor ? { createdAt: { lt: cursor } } : {}),
                },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                take: 25,
                select: {
                    id: true,
                    type: true,
                    label: true,
                    description: true,
                    actorName: true,
                    actorUserId: true,
                    createdAt: true,
                },
            });
            if (batch.length === 0) {
                exhausted = true;
                break;
            }
            for (const a of batch) {
                if (isHiddenOrderTimelineActivity(a))
                    continue;
                mapped.push({
                    id: a.id,
                    type: this.mapTimelineType(a.type),
                    label: a.label,
                    description: a.description ?? undefined,
                    timestamp: a.createdAt.toISOString(),
                    actorName: a.actorName ?? undefined,
                });
                if (mapped.length >= limit + 1)
                    break;
            }
            cursor = batch[batch.length - 1].createdAt;
            if (batch.length < 25)
                exhausted = true;
        }
        const page = mapped.slice(0, limit);
        const hasMore = mapped.length > limit;
        const last = page[page.length - 1];
        return {
            items: page,
            hasMore,
            nextBefore: hasMore && last ? last.timestamp : undefined,
        };
    }
    /**
     * Status-derived courier progress until live courier booking is wired.
     * Honest UX: no fake tracking IDs.
     */
    async getCourierTracking(organizationId, idOrNumber) {
        const row = await this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            include: {
                activities: { orderBy: { createdAt: 'asc' } },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Order not found');
        const status = row.status;
        const courierRelevant = [
            'confirmed',
            'processing',
            'processing_2',
            'in_courier',
            'delivered',
            'completed',
        ];
        if (!courierRelevant.includes(status) && status !== 'cancelled') {
            throw new common_1.NotFoundException('Courier tracking not available for this status');
        }
        const findActivity = (match) => row.activities.find((a) => match(a.type, a.label));
        const createdAt = row.createdAt.toISOString();
        const confirmed = findActivity((t, l) => t === 'confirmed' || l.toLowerCase().includes('confirmed'));
        const inCourier = findActivity((_t, l) => l.toLowerCase().includes('in_courier') ||
            l.toLowerCase().includes('in courier') ||
            l.toLowerCase().includes('courier'));
        const delivered = findActivity((t, l) => t === 'delivered' || l.toLowerCase().includes('delivered'));
        const rank = {
            pending: 0,
            pending_2: 0,
            pending_3: 0,
            confirmed: 1,
            hold: 1,
            processing: 2,
            processing_2: 2,
            in_courier: 3,
            delivered: 4,
            completed: 5,
            cancelled: -1,
        };
        const currentRank = rank[status] ?? 0;
        const steps = [
            {
                id: 'created',
                label: 'Order created',
                completed: true,
                timestamp: createdAt,
            },
            {
                id: 'confirmed',
                label: 'Confirmed / ready for dispatch',
                completed: currentRank >= 1,
                timestamp: confirmed?.createdAt.toISOString(),
            },
            {
                id: 'processing',
                label: 'Processing / packing',
                completed: currentRank >= 2,
                timestamp: currentRank >= 2
                    ? (findActivity((_t, l) => l.toLowerCase().includes('processing'))?.createdAt.toISOString() ?? undefined)
                    : undefined,
            },
            {
                id: 'in_courier',
                label: 'Handed to courier',
                completed: currentRank >= 3,
                timestamp: inCourier?.createdAt.toISOString(),
            },
            {
                id: 'delivered',
                label: 'Delivered',
                completed: currentRank >= 4,
                timestamp: delivered?.createdAt.toISOString(),
            },
        ];
        const current = steps.filter((s) => s.completed).at(-1)?.label ??
            (status === 'cancelled' ? 'Cancelled' : status);
        return {
            courierName: row.courierProvider === 'pathao'
                ? 'Pathao'
                : row.courierProvider === 'carrybee'
                    ? 'Carrybee'
                    : row.pathaoCity
                        ? 'Pathao'
                        : row.carrybeeCity
                            ? 'Carrybee'
                            : 'Courier',
            trackingId: row.courierConsignmentId ?? row.courierTrackingCode ?? undefined,
            currentStatus: status === 'cancelled' ? 'Cancelled' : row.courierStatus || current,
            steps: status === 'cancelled'
                ? [
                    ...steps.slice(0, 2),
                    {
                        id: 'cancelled',
                        label: 'Order cancelled',
                        completed: true,
                        timestamp: findActivity((t) => t === 'cancelled')?.createdAt.toISOString(),
                    },
                ]
                : steps,
        };
    }
    /**
     * Parcel scan. Order number wins. A digits-only code falls back to the
     * customer mobile so stickers printed before order-number barcodes still scan.
     * Includes recycle-bin rows so the desk can say why a parcel will not move.
     */
    async lookupScanCode(organizationId, raw) {
        const code = raw.trim().replace(/^#/, '').replace(/\s+/g, '');
        if (!code)
            return { orders: [] };
        const select = {
            id: true,
            orderNumber: true,
            customerName: true,
            customerPhone: true,
            status: true,
            deletedAt: true,
            altMobile: true,
        };
        const byNumber = await this.prisma.order.findMany({
            where: {
                organizationId,
                orderNumber: { equals: code, mode: 'insensitive' },
            },
            select,
            take: 5,
        });
        const mapRow = (row) => ({
            id: row.id,
            orderNumber: row.orderNumber,
            customerName: row.customerName,
            customerPhone: row.customerPhone,
            status: row.status,
            deleted: row.deletedAt != null,
        });
        if (byNumber.length)
            return { orders: byNumber.map(mapRow) };
        if (!/^\d{10,13}$/.test(code))
            return { orders: [] };
        const rows = await this.prisma.order.findMany({
            where: {
                organizationId,
                OR: [
                    { customerPhone: { contains: code } },
                    { altMobile: { contains: code } },
                ],
            },
            select,
            orderBy: { createdAt: 'desc' },
            take: 40,
        });
        const matched = rows.filter((row) => {
            const primary = (row.customerPhone ?? '').replace(/\D/g, '');
            const alt = (row.altMobile ?? '').replace(/\D/g, '');
            return (primary === code ||
                alt === code ||
                primary.endsWith(code) ||
                code.endsWith(primary));
        });
        return { orders: matched.map(mapRow) };
    }
    async listByPhone(organizationId, phone, excludeIdOrNumber, accessFilters = []) {
        const digits = phone.replace(/\D/g, '');
        if (!digits)
            return [];
        const rows = await this.prisma.order.findMany({
            where: {
                organizationId,
                ...(accessFilters.length ? { AND: accessFilters } : {}),
                OR: [
                    { customerPhone: { contains: digits } },
                    { altMobile: { contains: digits } },
                ],
                ...(excludeIdOrNumber
                    ? {
                        NOT: {
                            OR: [
                                { id: excludeIdOrNumber },
                                { orderNumber: excludeIdOrNumber },
                            ],
                        },
                    }
                    : {}),
            },
            include: {
                lineItems: { orderBy: { createdAt: 'asc' } },
                activities: { orderBy: { createdAt: 'asc' } },
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        const normalized = digits;
        const matched = rows.filter((row) => {
            const primary = (row.customerPhone ?? '').replace(/\D/g, '');
            const alt = (row.altMobile ?? '').replace(/\D/g, '');
            return (primary === normalized ||
                alt === normalized ||
                primary.endsWith(normalized) ||
                normalized.endsWith(primary));
        });
        return Promise.all(matched.map((row) => this.toDetailEnriched(organizationId, row)));
    }
    async checkDuplicate(organizationId, phone, options) {
        const normalized = phone.trim();
        if (!normalized)
            return { isDuplicate: false };
        const windowHours = options?.windowHours && options.windowHours > 0
            ? options.windowHours
            : 72;
        const since = new Date(Date.now() - windowHours * 60 * 60 * 1000);
        const productIds = (options?.productIds ?? []).filter(Boolean);
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                customerPhone: normalized,
                createdAt: { gte: since },
                deletedAt: null,
                status: {
                    notIn: [
                        'cancelled',
                        'delivered',
                        'completed',
                        types_1.INCOMPLETE_ORDER_STATUS,
                    ],
                },
                ...(productIds.length
                    ? {
                        lineItems: {
                            some: {
                                OR: [
                                    { productId: { in: productIds } },
                                    { variantId: { in: productIds } },
                                ],
                            },
                        },
                    }
                    : {}),
            },
            orderBy: { createdAt: 'desc' },
            select: { id: true, orderNumber: true },
        });
        if (!existing)
            return { isDuplicate: false };
        return {
            isDuplicate: true,
            existingOrderId: existing.id,
            existingOrderNumber: existing.orderNumber,
            message: productIds.length
                ? `Similar order ${existing.orderNumber} found for this phone + product(s) within ${windowHours}h`
                : `Similar order ${existing.orderNumber} found for this phone within ${windowHours}h`,
        };
    }
    async lookupCustomer(organizationId, phone) {
        const normalized = phone.trim();
        if (!normalized)
            return null;
        const phoneKey = (0, phone_util_1.normalizeBdPhone)(normalized);
        const profile = phoneKey
            ? await this.prisma.customer.findUnique({
                where: {
                    organizationId_phoneNormalized: {
                        organizationId,
                        phoneNormalized: phoneKey,
                    },
                },
            })
            : null;
        if (profile) {
            await this.customers.refreshStats(organizationId, profile.id);
            const fresh = await this.prisma.customer.findFirstOrThrow({
                where: { id: profile.id },
            });
            return {
                mobile: fresh.phone,
                name: fresh.name,
                email: fresh.email ?? '',
                address: fresh.address ?? '',
                district: fresh.district ?? fresh.area ?? '',
                orderSource: fresh.source ?? '',
                customerTag: fresh.tags[0] ?? '',
                stats: {
                    totalOrders: fresh.orderCount,
                    completedDelivered: fresh.deliveredCount,
                    failedCount: fresh.failedCount,
                    totalSpent: fresh.totalSpent,
                },
            };
        }
        const digits = normalized.replace(/\D/g, '');
        const orders = digits
            ? await this.prisma.order.findMany({
                where: {
                    organizationId,
                    deletedAt: null,
                    status: { not: types_1.INCOMPLETE_ORDER_STATUS },
                    OR: [
                        { customerPhone: { contains: digits } },
                        { altMobile: { contains: digits } },
                    ],
                },
                orderBy: { createdAt: 'desc' },
                take: 200,
            })
            : [];
        const matched = orders.filter((row) => {
            const primary = (row.customerPhone ?? '').replace(/\D/g, '');
            const alt = (row.altMobile ?? '').replace(/\D/g, '');
            return primary === digits || alt === digits || primary.endsWith(digits) || digits.endsWith(primary);
        });
        if (matched.length === 0)
            return null;
        const deliveredStatuses = new Set(['delivered', 'completed', 'partial_delivered']);
        const failedStatuses = new Set(['failed', 'returned', 'pending_return', 'cancelled']);
        const latest = matched[0];
        const completedDelivered = matched.filter((order) => deliveredStatuses.has(order.status)).length;
        const failedCount = matched.filter((order) => failedStatuses.has(order.status)).length;
        const totalSpent = matched
            .filter((order) => order.status === 'delivered' || order.status === 'completed' || order.status === 'partial_delivered')
            .reduce((sum, order) => sum + (order.amount || 0), 0);
        return {
            mobile: latest.customerPhone,
            name: latest.customerName,
            email: latest.customerEmail ?? '',
            address: latest.shippingAddress ?? '',
            district: latest.district ?? latest.shippingArea,
            orderSource: latest.source,
            customerTag: latest.customerTag ?? '',
            stats: {
                totalOrders: matched.length,
                completedDelivered,
                failedCount,
                totalSpent,
            },
        };
    }
    async create(organizationId, input, actor, opts) {
        if (!input.lineItems?.length) {
            throw new common_1.BadRequestException('At least one line item is required');
        }
        if (!input.customerName?.trim() || !input.customerPhone?.trim()) {
            throw new common_1.BadRequestException('Customer name and phone are required');
        }
        if (!input.shippingAddress?.trim()) {
            throw new common_1.BadRequestException('Shipping address is required');
        }
        const clientIp = this.securityBlocks.sanitizeClientIp(input.clientIp);
        const skipBlockCheck = opts?.allowBlockedAsIncomplete &&
            input.status?.trim() === types_1.INCOMPLETE_ORDER_STATUS;
        if (!skipBlockCheck) {
            await this.securityBlocks.assertNotBlocked(organizationId, {
                phone: input.customerPhone,
                altMobile: input.altMobile,
                ip: clientIp,
            });
        }
        const options = await this.getFormOptions(organizationId);
        const inboundWebsite = Boolean(input.websiteStoreId?.trim());
        const status = input.status?.trim() ||
            (inboundWebsite ? options.statuses[0]?.value || 'pending' : '');
        if (!status) {
            throw new common_1.BadRequestException('Order status is required');
        }
        const source = input.source?.trim() ||
            (inboundWebsite
                ? options.sources[0]?.value || 'website'
                : types_1.DEFAULT_ORDER_SOURCE);
        if (!source) {
            throw new common_1.BadRequestException('Order source is required');
        }
        if (!inboundWebsite && !input.paymentMethod?.trim()) {
            throw new common_1.BadRequestException('Payment method is required');
        }
        // CRM creates require District; Woo / e-commerce intake may omit it.
        if (!(0, types_1.isInboundEcommerceOrder)({
            source,
            websiteStoreId: input.websiteStoreId,
        }) &&
            !(0, types_1.hasUsableDistrict)(input.district, input.shippingArea)) {
            throw new common_1.BadRequestException('District is required');
        }
        if (!(await this.orgOrderStatuses.isValidStatus(organizationId, status))) {
            throw new common_1.BadRequestException(`Invalid order status: ${status}`);
        }
        this.assertHoldRequiresFollowUpDate(status, input.followUpDate);
        const createdStatusReason = await this.resolveStatusReason(organizationId, status, input.statusReason, !inboundWebsite);
        // Website/Woo ingest always uses website|ecommerce; allow even if org
        // dropdown was seeded without those values (common on older tenants).
        const inboundSystemSource = inboundWebsite && (source === 'website' || source === 'ecommerce');
        if (!inboundSystemSource &&
            !options.sources.some((s) => s.value === source)) {
            throw new common_1.BadRequestException(`Invalid order source: ${source}`);
        }
        const lineRows = input.lineItems.map((line) => {
            const qty = Math.max(1, Math.floor(line.quantity));
            const unitPrice = Number(line.unitPrice) || 0;
            const discount = Number(line.discount ?? 0) || 0;
            const lineTotal = Math.max(0, qty * unitPrice - discount);
            return {
                productId: line.productId ?? null,
                variantId: line.variantId ?? null,
                productName: line.productName,
                variationLabel: line.variationLabel ?? null,
                sku: line.sku ?? null,
                quantity: qty,
                unitPrice,
                discount,
                lineTotal,
            };
        });
        const subtotal = lineRows.reduce((sum, l) => sum + l.lineTotal, 0);
        let discount = Number(input.discount ?? 0) || 0;
        const deliveryCharge = Number(input.deliveryCharge ?? 0) || 0;
        let couponCode = input.couponCode?.trim() || null;
        if (couponCode) {
            const validated = await this.coupons.validate(organizationId, couponCode, Math.max(0, subtotal));
            if (!validated.valid || !validated.coupon) {
                throw new common_1.BadRequestException(validated.message || 'Invalid coupon');
            }
            const couponDiscount = this.coupons.calcDiscount(validated.coupon, Math.max(0, subtotal));
            const manualPart = Math.max(0, discount - couponDiscount);
            discount = manualPart + couponDiscount;
            couponCode = validated.coupon.code;
        }
        const amount = Math.max(0, subtotal - discount + deliveryCharge);
        const paidAmount = Number(input.paidAmount ?? 0) || 0;
        const paymentMethod = input.paymentMethod ?? null;
        const paymentStatus = this.resolvePaymentStatus(input.paymentStatus, paymentMethod, paidAmount, amount);
        const guessed = (0, address_location_1.matchAddressLocation)([input.shippingAddress, input.shippingArea, input.district]
            .map((part) => part?.trim())
            .filter(Boolean)
            .join(' '));
        const explicitDistrict = input.district?.trim() || '';
        const fromExplicit = explicitDistrict && explicitDistrict.toLowerCase() !== 'unknown'
            ? (0, address_location_1.matchAddressLocation)(explicitDistrict)
            : null;
        const typedArea = input.shippingArea?.trim();
        const shippingArea = (typedArea && typedArea.toLowerCase() !== 'unknown' ? typedArea : '') ||
            guessed?.zone ||
            guessed?.district ||
            fromExplicit?.district ||
            explicitDistrict ||
            input.pathaoCity?.trim() ||
            'Unknown';
        const district = fromExplicit?.district ||
            guessed?.district ||
            (explicitDistrict && explicitDistrict.toLowerCase() !== 'unknown' ? explicitDistrict : '') ||
            shippingArea;
        const pathaoCity = input.pathaoCity?.trim() || guessed?.city || null;
        const pathaoZone = input.pathaoZone?.trim() || guessed?.zone || null;
        const pathaoArea = input.pathaoArea?.trim() || guessed?.area || null;
        const explicitAssignedUserId = input.assignedUserId?.trim() || null;
        let explicitAssignedAgentName = input.assignedAgentName?.trim() || null;
        if (explicitAssignedUserId && !explicitAssignedAgentName) {
            const assignedUser = await this.prisma.user.findFirst({
                where: { id: explicitAssignedUserId, organizationId },
                select: { name: true },
            });
            explicitAssignedAgentName = assignedUser?.name?.trim() || null;
        }
        const hasRoutingOverride = Boolean(input.assignmentMode ||
            input.routingTeamIds?.length ||
            input.routingUserId);
        const routingOverride = hasRoutingOverride
            ? {
                mode: input.assignmentMode,
                teamIds: input.routingTeamIds,
                assigneeUserId: input.routingUserId,
            }
            : undefined;
        let salesAssignedUserId = null;
        let salesAssignedName = null;
        if (explicitAssignedUserId || explicitAssignedAgentName) {
            salesAssignedUserId = explicitAssignedUserId;
            salesAssignedName = explicitAssignedAgentName;
        }
        else if (hasRoutingOverride) {
            const routed = await this.resolveRoutingAssignee(organizationId, 'order', routingOverride);
            salesAssignedUserId = routed?.userId ?? null;
            salesAssignedName = routed?.userName ?? null;
        }
        else if (inboundWebsite) {
            const routed = (await this.statusRoutingPick(organizationId, status)) ??
                (await this.resolveRoutingAssignee(organizationId, 'order'));
            salesAssignedUserId = routed?.userId ?? null;
            salesAssignedName = routed?.userName ?? null;
        }
        else {
            // CRM manual create — credit the logged-in creator unless explicitly overridden.
            salesAssignedUserId = actor.userId ?? null;
            salesAssignedName = actor.name?.trim() || null;
        }
        const creditNow = await this.shouldSnapshotOrderCredit(organizationId, status);
        await this.assertCanSetSurveyCompletedTag(organizationId, actor, input.orderTag, null);
        const createSurveyCredits = (0, types_1.isSurveyCompletedOrderTag)(input.orderTag)
            ? await this.buildSurveyEventCredit(organizationId, actor, null)
            : null;
        const created = await this.prisma.$transaction(async (tx) => {
            // Lock per org so concurrent Woo/webhook creates cannot reuse the same number.
            // Soft-deleted rows still occupy unique orderNumber — include them in MAX.
            const orderNumber = await this.nextOrderNumber(organizationId, tx);
            const customer = await this.customers.ensureFromOrder(organizationId, {
                name: input.customerName.trim(),
                phone: input.customerPhone.trim(),
                email: input.customerEmail,
                altMobile: input.altMobile,
                district,
                area: shippingArea,
                address: input.shippingAddress.trim(),
                source,
                assignedAgentName: salesAssignedName,
                notes: input.customerNote,
            }, tx);
            const order = await tx.order.create({
                data: {
                    organizationId,
                    orderNumber,
                    status,
                    statusReason: createdStatusReason?.value ?? null,
                    statusReasonLabel: createdStatusReason?.label ?? null,
                    customerId: customer.id,
                    customerName: input.customerName.trim(),
                    customerPhone: input.customerPhone.trim(),
                    customerEmail: input.customerEmail?.trim() || null,
                    altMobile: input.altMobile?.trim() || null,
                    customerNote: input.customerNote?.trim() || null,
                    customerTag: input.customerTag?.trim() || null,
                    orderTag: input.orderTag?.trim() || null,
                    source,
                    itemsCount: lineRows.reduce((sum, l) => sum + l.quantity, 0),
                    subtotal,
                    discount,
                    deliveryCharge,
                    amount,
                    paidAmount,
                    paymentStatus,
                    paymentMethod,
                    assignedAgentName: salesAssignedName,
                    assignedUserId: salesAssignedUserId,
                    ...(creditNow
                        ? {
                            orderCreditUserId: salesAssignedUserId,
                            orderCreditAgentName: salesAssignedName,
                            orderCreditedAt: new Date(),
                        }
                        : {}),
                    shippingArea,
                    shippingAddress: input.shippingAddress.trim(),
                    district,
                    pathaoCity,
                    pathaoZone,
                    pathaoArea,
                    pathaoCityId: input.pathaoCityId !== undefined && input.pathaoCityId !== null
                        ? Math.floor(Number(input.pathaoCityId))
                        : null,
                    pathaoZoneId: input.pathaoZoneId !== undefined && input.pathaoZoneId !== null
                        ? Math.floor(Number(input.pathaoZoneId))
                        : null,
                    pathaoAreaId: input.pathaoAreaId !== undefined && input.pathaoAreaId !== null
                        ? Math.floor(Number(input.pathaoAreaId))
                        : null,
                    carrybeeCity: input.carrybeeCity?.trim() || null,
                    carrybeeZone: input.carrybeeZone?.trim() || null,
                    carrybeeArea: input.carrybeeArea?.trim() || null,
                    carrybeeCityId: input.carrybeeCityId !== undefined && input.carrybeeCityId !== null
                        ? Math.floor(Number(input.carrybeeCityId))
                        : null,
                    carrybeeZoneId: input.carrybeeZoneId !== undefined && input.carrybeeZoneId !== null
                        ? Math.floor(Number(input.carrybeeZoneId))
                        : null,
                    carrybeeAreaId: input.carrybeeAreaId !== undefined && input.carrybeeAreaId !== null
                        ? Math.floor(Number(input.carrybeeAreaId))
                        : null,
                    notes: input.notes?.trim() || null,
                    courierNote: input.courierNote?.trim() || null,
                    packingNote: input.packingNote?.trim() || null,
                    referenceNo: input.referenceNo?.trim() || null,
                    orderDate: input.orderDate
                        ? new Date(input.orderDate)
                        : (input.createdAt ?? new Date()),
                    ...(input.createdAt ? { createdAt: input.createdAt } : {}),
                    skipFollowup: Boolean(input.skipFollowup),
                    couponCode,
                    courierChargedToMe: Number(input.courierChargedToMe ?? 0) || 0,
                    leadId: input.leadId || null,
                    utmSource: input.utmSource?.trim() || null,
                    utmId: input.utmId?.trim() || null,
                    utmContent: input.utmContent?.trim() || null,
                    utmCampaign: input.utmCampaign?.trim() || null,
                    utmMedium: input.utmMedium?.trim() || null,
                    landingUrl: input.landingUrl?.trim() || null,
                    referrerUrl: input.referrerUrl?.trim() || null,
                    courierWeightKg: input.courierWeightKg !== undefined &&
                        input.courierWeightKg !== null
                        ? Math.max(0.1, Number(input.courierWeightKg))
                        : null,
                    courierDeliveryType: input.courierDeliveryType === 'express' ||
                        input.courierDeliveryType === 'normal'
                        ? input.courierDeliveryType
                        : null,
                    attachmentNames: input.attachmentNames ?? [],
                    attachmentUrls: input.attachmentUrls ?? [],
                    websiteStoreId: input.websiteStoreId?.trim() || null,
                    externalOrderId: input.externalOrderId?.trim() || null,
                    inboundOriginalSnapshot: input.websiteStoreId
                        ? {
                            amount,
                            lines: lineRows.map((l) => ({
                                productId: l.productId,
                                variantId: l.variantId,
                                sku: l.sku,
                                quantity: l.quantity,
                                unitPrice: l.unitPrice,
                            })),
                        }
                        : client_1.Prisma.DbNull,
                    incentiveFlags: client_1.Prisma.DbNull,
                    ...(createSurveyCredits
                        ? { incentiveEventCredits: createSurveyCredits }
                        : {}),
                    clientIp: clientIp ?? null,
                    externalStatus: input.externalStatus?.trim().slice(0, 64) || null,
                    ...(status === types_1.INCOMPLETE_ORDER_STATUS
                        ? {
                            incompleteAt: input.createdAt ?? new Date(),
                            incompleteReason: normalizeIncompleteReason(input.incompleteReason, inboundWebsite ? 'other' : 'manual'),
                        }
                        : {}),
                    createdByUserId: actor.userId ?? null,
                    createdByName: actor.name ?? null,
                    lineItems: {
                        create: lineRows.map((l) => ({
                            organizationId,
                            ...l,
                        })),
                    },
                    activities: {
                        create: [
                            {
                                organizationId,
                                type: 'created',
                                label: 'Order created',
                                description: `Order ${orderNumber} created`,
                                actorUserId: actor.userId ?? null,
                                actorName: actor.name ?? null,
                            },
                            // Website ingest must not create a default "Note updated" activity —
                            // only staff-entered notes (manual) belong in Activity.
                            ...(input.notes?.trim() && !input.websiteStoreId
                                ? [
                                    {
                                        organizationId,
                                        type: 'note',
                                        label: 'Note updated',
                                        description: input.notes.trim(),
                                        actorUserId: actor.userId ?? null,
                                        actorName: actor.name ?? null,
                                    },
                                ]
                                : []),
                        ],
                    },
                },
                include: {
                    lineItems: { orderBy: { createdAt: 'asc' } },
                    activities: { orderBy: { createdAt: 'asc' } },
                },
            });
            return order;
        });
        if (created.customerId) {
            await this.customers.refreshStats(organizationId, created.customerId);
        }
        if (couponCode) {
            await this.coupons.consumeUsage(organizationId, couponCode);
        }
        if (input.leadId) {
            await this.leads.markConverted(organizationId, input.leadId, created.orderNumber, actor);
        }
        await this.followups.createFromOrder(organizationId, {
            orderId: created.id,
            orderNumber: created.orderNumber,
            customerName: created.customerName,
            phone: created.customerPhone,
            address: created.shippingAddress,
            district: created.district,
            area: created.shippingArea,
            source: created.source,
            assignedAgentName: created.assignedAgentName,
            customerNotes: created.customerNote,
            lineItems: created.lineItems.map((l) => ({
                productName: l.productName,
                quantity: l.quantity,
            })),
            skipFollowup: Boolean(input.skipFollowup),
            customerId: created.customerId,
        }, actor);
        await this.orderPayments.ensureForOrder(organizationId, {
            id: created.id,
            amount: created.amount,
            paidAmount: created.paidAmount,
            paymentStatus: created.paymentStatus,
            paymentMethod: created.paymentMethod,
        }, actor);
        if (created.status === 'hold' && input.followUpDate?.trim()) {
            await this.upsertOrderFollowUpSchedule(organizationId, created, input.followUpDate, actor);
        }
        // List success rate is cache-only. Publish create immediately so the row
        // appears, then warm courier history and publish again when cache is ready.
        this.orderRealtime.publish(organizationId, {
            reason: 'created',
            orderId: created.id,
            status: created.status,
        });
        clearNavStatusCountCache(organizationId);
        void this.courierPhoneHistory
            .ensureFresh(organizationId, created.customerPhone)
            .then(() => {
            this.orderRealtime.publish(organizationId, {
                reason: 'updated',
                orderId: created.id,
                status: created.status,
            });
        });
        return this.toDetailEnriched(organizationId, created);
    }
    async updateStatus(organizationId, idOrNumber, nextStatus, actor, options) {
        if (!nextStatus?.trim()) {
            throw new common_1.BadRequestException('status is required');
        }
        const status = nextStatus.trim();
        if (!(await this.orgOrderStatuses.isValidStatus(organizationId, status))) {
            throw new common_1.BadRequestException(`Invalid order status: ${status}`);
        }
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                deletedAt: null,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            include: { lineItems: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        const prev = existing.status;
        if (prev === status) {
            return this.getById(organizationId, existing.id);
        }
        // District field must be set (Unknown counts as empty) before any status change.
        if ((0, address_location_1.isUnknownPlace)(existing.district)) {
            throw new common_1.BadRequestException('District is required. Set District on the order, then change status.');
        }
        const incompleteSettings = await (0, incomplete_settings_1.readIncompleteSettings)(this.prisma, organizationId);
        const conversionExclude = new Set(incompleteSettings.excludeStatusSlugs);
        const resolvedStatusReason = await this.resolveStatusReason(organizationId, status, options?.statusReason, Boolean(options?.requireStatusReason));
        // Cancelling a booked order must cancel the remote consignment first.
        if (status === 'cancelled' && existing.courierConsignmentId) {
            await this.cancelRemoteCourierOrThrow(organizationId, existing, {
                reason: 'Order cancelled in CRM',
            });
        }
        const shouldCut = STOCK_CUT_ON_ENTER_STATUSES.has(status) &&
            !STOCK_CUT_ON_ENTER_STATUSES.has(prev) &&
            !existing.stockDeductedAt;
        const shouldRestock = shouldRestockOnStatusChange({
            prev,
            next: status,
            stockDeducted: Boolean(existing.stockDeductedAt),
            courierBooked: Boolean(existing.courierConsignmentId),
        });
        let cutWarehouseId;
        if (shouldCut) {
            cutWarehouseId = await this.resolveFulfillmentWarehouseId(organizationId, existing, options?.fulfillmentWarehouseId);
        }
        const restockWarehouseId = existing.fulfillmentWarehouseId ?? undefined;
        const hasAgent = Boolean(existing.assignedUserId || existing.assignedAgentName?.trim());
        // Shopper submitted the Incomplete lead themselves: the recovery agent did
        // not convert it, so route it like a fresh order (status rule → default sales).
        const customerSubmitted = prev === types_1.INCOMPLETE_ORDER_STATUS &&
            status !== types_1.INCOMPLETE_ORDER_STATUS &&
            options?.incompleteResolvedVia === 'customer';
        let statusRouted = null;
        if (customerSubmitted) {
            statusRouted =
                (await this.statusRoutingPick(organizationId, status)) ??
                    (await this.resolveRoutingAssignee(organizationId, 'order'));
            if (statusRouted?.userId === existing.assignedUserId)
                statusRouted = null;
        }
        else if (!hasAgent) {
            statusRouted = await this.statusRoutingPick(organizationId, status);
        }
        const willSnapshotOrderCredit = (await this.shouldSnapshotOrderCredit(organizationId, status)) &&
            !existing.orderCreditedAt;
        // Recovery event credit = rescued from incomplete / hold / cancel — not a
        // normal pending→confirmed sale (that is order_count only).
        const recoveryFromStatuses = new Set([
            'hold',
            'hold_followup',
            'incomplete',
            'pending_incomplete',
            'cancelled',
            'canceled',
        ]);
        const willCreditRecovery = !customerSubmitted &&
            Boolean(actor.userId?.trim()) &&
            recoveryFromStatuses.has(prev.trim().toLowerCase()) &&
            (await this.shouldSnapshotOrderCredit(organizationId, status));
        const statusEventCredits = [];
        if (!customerSubmitted &&
            actor.userId?.trim() &&
            (willSnapshotOrderCredit || willCreditRecovery)) {
            const actorUser = await this.prisma.user.findFirst({
                where: { id: actor.userId, organizationId },
                select: { teamId: true, team: { select: { name: true } } },
            });
            const teamId = actorUser?.teamId ?? null;
            const teamName = actorUser?.team?.name?.trim() || null;
            const at = new Date().toISOString();
            const agentName = actor.name?.trim() || 'Member';
            if (willSnapshotOrderCredit) {
                statusEventCredits.push({
                    userId: actor.userId,
                    agentName,
                    at,
                    kind: 'order',
                    teamId,
                    teamName,
                });
            }
            if (willCreditRecovery) {
                statusEventCredits.push({
                    userId: actor.userId,
                    agentName,
                    at,
                    kind: 'recovery',
                    teamId,
                    teamName,
                });
            }
        }
        const nextStatusEventCredits = statusEventCredits.length > 0
            ? this.appendIncentiveEventCredits(existing
                .incentiveEventCredits, statusEventCredits)
            : null;
        const statusTouchUserIds = [
            statusRouted?.userId ?? existing.assignedUserId,
            existing
                .logisticAssignedUserId,
            willSnapshotOrderCredit
                ? (statusRouted?.userId ?? existing.assignedUserId ?? null)
                : existing.orderCreditUserId,
            actor.userId,
        ];
        const statusTeamByUserId = await this.resolveUserTeamMap(organizationId, statusTouchUserIds);
        const nextStatusEmployeeTouches = this.buildEmployeeTouches({
            assignedUserId: statusRouted?.userId ?? existing.assignedUserId,
            assignedAgentName: statusRouted?.userName ?? existing.assignedAgentName,
            logisticAssignedUserId: existing.logisticAssignedUserId,
            logisticAssignedAgentName: existing.logisticAssignedAgentName,
            orderCreditUserId: willSnapshotOrderCredit
                ? (statusRouted?.userId ?? existing.assignedUserId ?? null)
                : existing.orderCreditUserId,
            orderCreditAgentName: willSnapshotOrderCredit
                ? (statusRouted?.userName ?? existing.assignedAgentName ?? null)
                : existing
                    .orderCreditAgentName,
            eventCredits: nextStatusEventCredits ??
                this.readIncentiveEventCredits(existing
                    .incentiveEventCredits),
            teamByUserId: statusTeamByUserId,
        });
        const updated = await this.prisma.$transaction(async (tx) => {
            if (shouldCut && cutWarehouseId) {
                await this.inventory.applyOrderStockDeltas(tx, organizationId, existing.lineItems.map((l) => ({
                    productId: l.productId,
                    variantId: l.variantId,
                    quantity: l.quantity,
                    productName: l.productName,
                })), {
                    sign: -1,
                    orderNumber: existing.orderNumber,
                    orderId: existing.id,
                    actor: { userId: actor.userId, name: actor.name },
                    warehouseId: cutWarehouseId,
                });
            }
            if (shouldRestock) {
                const restockLines = existing.lineItems
                    .map((l) => {
                    const already = l.returnedQuantity ?? 0;
                    const qty = Math.max(0, l.quantity - already);
                    return {
                        productId: l.productId,
                        variantId: l.variantId,
                        quantity: qty,
                        productName: l.productName,
                        lineId: l.id,
                        fullQty: l.quantity,
                    };
                })
                    .filter((l) => l.quantity > 0);
                if (restockLines.length > 0) {
                    await this.inventory.applyOrderStockDeltas(tx, organizationId, restockLines.map((l) => ({
                        productId: l.productId,
                        variantId: l.variantId,
                        quantity: l.quantity,
                        productName: l.productName,
                    })), {
                        sign: 1,
                        orderNumber: existing.orderNumber,
                        orderId: existing.id,
                        actor: { userId: actor.userId, name: actor.name },
                        warehouseId: restockWarehouseId,
                    });
                }
                for (const line of existing.lineItems) {
                    await tx.orderItem.update({
                        where: { id: line.id },
                        data: { returnedQuantity: line.quantity },
                    });
                }
            }
            return tx.order.update({
                where: { id: existing.id },
                data: {
                    status,
                    ...(() => {
                        const kind = statusReasonKind(status);
                        if (!kind) {
                            return { statusReason: null, statusReasonLabel: null };
                        }
                        if (resolvedStatusReason) {
                            return {
                                statusReason: resolvedStatusReason.value,
                                statusReasonLabel: resolvedStatusReason.label,
                            };
                        }
                        const prevKind = statusReasonKind(prev);
                        if (prevKind === kind) {
                            return {
                                statusReason: existing.statusReason ??
                                    null,
                                statusReasonLabel: existing
                                    .statusReasonLabel ?? null,
                            };
                        }
                        return { statusReason: null, statusReasonLabel: null };
                    })(),
                    ...this.incompleteTrackingPatch(existing, status, options?.incompleteReason, options?.incompleteResolvedVia, options?.resolvedAt, conversionExclude),
                    ...(shouldCut && cutWarehouseId
                        ? { fulfillmentWarehouseId: cutWarehouseId }
                        : {}),
                    ...(status === 'cancelled' && existing.courierConsignmentId
                        ? this.courierClearFields()
                        : {}),
                    ...(statusRouted
                        ? {
                            assignedUserId: statusRouted.userId,
                            assignedAgentName: statusRouted.userName,
                        }
                        : {}),
                    ...(willSnapshotOrderCredit
                        ? {
                            orderCreditUserId: statusRouted?.userId ?? existing.assignedUserId ?? null,
                            orderCreditAgentName: statusRouted?.userName ?? existing.assignedAgentName ?? null,
                            orderCreditedAt: new Date(),
                        }
                        : {}),
                    ...(nextStatusEventCredits
                        ? { incentiveEventCredits: nextStatusEventCredits }
                        : {}),
                    employeeTouches: nextStatusEmployeeTouches,
                    stockDeductedAt: shouldCut
                        ? new Date()
                        : shouldRestock
                            ? null
                            : undefined,
                    // Website "customer submitted" Incomplete→Pending is silent in Activity.
                    // Manual status changes (staff) still get a timeline entry.
                    ...(customerSubmitted
                        ? {}
                        : {
                            activities: {
                                create: {
                                    organizationId,
                                    type: status === 'cancelled'
                                        ? 'cancelled'
                                        : status === 'confirmed'
                                            ? 'confirmed'
                                            : 'note',
                                    label: `Status changed to ${status}`,
                                    description: (status === 'cancelled' && existing.courierConsignmentId
                                        ? `${prev} → ${status} · courier consignment cancelled`
                                        : shouldCut && cutWarehouseId
                                            ? `${prev} → ${status} · stock from warehouse`
                                            : `${prev} → ${status}`) +
                                        (resolvedStatusReason
                                            ? ` · ${resolvedStatusReason.label}`
                                            : '') +
                                        (statusRouted
                                            ? ` · auto-assigned to ${statusRouted.userName}`
                                            : ''),
                                    actorUserId: actor.userId ?? null,
                                    actorName: actor.name ?? null,
                                },
                            },
                            ...(actor.userId
                                ? {
                                    memberEditedAt: new Date(),
                                    ...(!existing
                                        .memberOpenedAt
                                        ? { memberOpenedAt: new Date() }
                                        : {}),
                                }
                                : {}),
                        }),
                },
                include: {
                    lineItems: { orderBy: { createdAt: 'asc' } },
                    activities: { orderBy: { createdAt: 'asc' } },
                    fulfillmentWarehouse: { select: { id: true, name: true } },
                },
            });
        });
        // Keep Follow-ups Due honest: close open order-linked follow-ups when the
        // order leaves Hold/Hold Followup or reaches a resolved/progressed status.
        // Awaited before automations so a status-map rule cannot race a stale open row.
        // Do not close while staying in hold / hold_followup (callback still owed).
        if (!HOLD_CALLBACK_STATUSES.has(status)) {
            const leftHoldCallback = HOLD_CALLBACK_STATUSES.has(prev);
            const enteredCloseStatus = ORDER_FOLLOWUP_CLOSE_STATUSES.has(status);
            if (leftHoldCallback || enteredCloseStatus) {
                const outcome = status === 'cancelled' || status === 'returned'
                    ? 'done'
                    : 'converted';
                try {
                    await this.followups.closeOpenForOrder(organizationId, updated.id, {
                        outcome,
                        orderStatus: status,
                        actor,
                    });
                }
                catch (err) {
                    this.logger.warn(`Follow-up close skipped for ${updated.orderNumber}: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        }
        if (updated.customerId &&
            (prev === types_1.INCOMPLETE_ORDER_STATUS || status === types_1.INCOMPLETE_ORDER_STATUS)) {
            await this.customers
                .refreshStats(organizationId, updated.customerId)
                .catch(() => undefined);
        }
        // Best-effort auto SMS / follow-up — never fail the status change
        void this.sms
            .tryAutoSmsOnStatusChange(organizationId, updated.id, status)
            .catch(() => undefined);
        void this.automations
            .tryAutoFollowupOnStatusChange(organizationId, updated.id, status)
            .catch(() => undefined);
        void this.metaCapi
            ?.onStatusChange(organizationId, updated.id, status)
            .catch(() => undefined);
        if (status === 'hold') {
            // Courier sync can land on Hold without a date. Always schedule a callback
            // (today in Dhaka) so Follow-ups Due and Hold → Hold Followup stay honest.
            await this.upsertOrderFollowUpSchedule(organizationId, { id: updated.id }, options?.followUpDate?.trim() || (0, order_hold_workflow_util_1.dhakaYmd)(), actor);
            this.orderRealtime.publish(organizationId, {
                reason: 'status',
                orderId: updated.id,
                status,
            });
            clearNavStatusCountCache(organizationId);
            return this.getById(organizationId, updated.id);
        }
        this.orderRealtime.publish(organizationId, {
            reason: 'status',
            orderId: updated.id,
            status,
        });
        clearNavStatusCountCache(organizationId);
        return this.toDetailEnriched(organizationId, updated);
    }
    /**
     * Incomplete funnel bookkeeping. `incompleteAt` marks when a lead entered
     * Incomplete; `incompleteResolvedAt` marks conversion to a real order
     * (any status except incomplete / cancelled), `incompleteResolvedVia` who did it.
     * On conversion `createdAt` / `orderDate` move to the submit time so the order
     * lists, date-filters and reports as a new order that day; the lead time stays
     * in `incompleteAt`. A shop time that is missing or still the checkout-start
     * time is ignored — the order is dated when this submit reached the CRM.
     */
    incompleteTrackingPatch(existing, status, reason, resolvedVia = 'team', resolvedAt, conversionExclude = new Set(['cancelled'])) {
        if (status === types_1.INCOMPLETE_ORDER_STATUS) {
            return {
                incompleteAt: existing.incompleteAt ?? new Date(),
                incompleteResolvedAt: null,
                incompleteResolvedVia: null,
                incompleteReason: normalizeIncompleteReason(reason ?? existing.incompleteReason, 'manual'),
            };
        }
        if (existing.incompleteAt && conversionExclude.has(status)) {
            return {
                incompleteResolvedAt: null,
                incompleteResolvedVia: null,
            };
        }
        if (existing.incompleteAt && !existing.incompleteResolvedAt) {
            const at = incompleteSubmitOrderTime(existing.incompleteAt, resolvedAt, new Date());
            // First conversion only moves the list date. If createdAt was already
            // moved past the lead (prior convert → reopen → convert again), keep it
            // so daily counts are not restamped onto "today" by Woo auto-sync.
            const createdMs = existing.createdAt?.getTime() ?? existing.incompleteAt.getTime();
            const alreadyDated = createdMs > existing.incompleteAt.getTime() + INCOMPLETE_SUBMIT_MATCHES_LEAD_MS;
            return {
                incompleteResolvedAt: at,
                incompleteResolvedVia: resolvedVia,
                ...(alreadyDated ? {} : { createdAt: at, orderDate: at }),
            };
        }
        return {};
    }
    /** Partial or full line returns — restocks returned qty and sets pending_return / returned. */
    async returnLines(organizationId, idOrNumber, payload, actor) {
        const lines = payload.lines ?? [];
        if (lines.length === 0)
            throw new common_1.BadRequestException('lines required');
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                deletedAt: null,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            include: { lineItems: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        const byId = new Map(existing.lineItems.map((l) => [l.id, l]));
        const deltas = [];
        for (const row of lines) {
            const line = byId.get(row.lineItemId);
            if (!line)
                throw new common_1.BadRequestException(`Unknown line item: ${row.lineItemId}`);
            const addQty = Math.floor(row.quantity);
            if (addQty <= 0)
                throw new common_1.BadRequestException('Return quantity must be positive');
            const already = line.returnedQuantity ?? 0;
            const remaining = line.quantity - already;
            if (addQty > remaining) {
                throw new common_1.BadRequestException(`Cannot return ${addQty} of ${line.productName} — only ${remaining} left`);
            }
            deltas.push({
                lineId: line.id,
                addQty,
                productId: line.productId,
                variantId: line.variantId,
                productName: line.productName,
                nextReturned: already + addQty,
            });
        }
        await this.prisma.$transaction(async (tx) => {
            if (existing.stockDeductedAt) {
                await this.inventory.applyOrderStockDeltas(tx, organizationId, deltas.map((d) => ({
                    productId: d.productId,
                    variantId: d.variantId,
                    quantity: d.addQty,
                    productName: d.productName,
                })), {
                    sign: 1,
                    orderNumber: existing.orderNumber,
                    orderId: existing.id,
                    actor: { userId: actor.userId, name: actor.name },
                    warehouseId: existing.fulfillmentWarehouseId ?? undefined,
                });
            }
            for (const d of deltas) {
                await tx.orderItem.update({
                    where: { id: d.lineId },
                    data: { returnedQuantity: d.nextReturned },
                });
            }
            const refreshed = await tx.orderItem.findMany({
                where: { orderId: existing.id },
            });
            const allReturned = refreshed.every((l) => (l.returnedQuantity ?? 0) >=
                l.quantity);
            const nextStatus = allReturned ? 'returned' : 'pending_return';
            await tx.order.update({
                where: { id: existing.id },
                data: {
                    status: nextStatus,
                    stockDeductedAt: allReturned ? null : existing.stockDeductedAt,
                    activities: {
                        create: {
                            organizationId,
                            type: 'note',
                            label: allReturned
                                ? 'Return completed'
                                : 'Partial return recorded',
                            description: deltas
                                .map((d) => `${d.productName} ×${d.addQty}`)
                                .join(', ')
                                .slice(0, 400),
                            actorUserId: actor.userId ?? null,
                            actorName: actor.name ?? null,
                        },
                    },
                },
            });
        });
        return this.getById(organizationId, existing.id);
    }
    /** Soft-delete → recycle bin; restock if stock was previously cut. */
    async softDelete(organizationId, idOrNumber, actor) {
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                deletedAt: null,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            include: { lineItems: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        if (existing.courierConsignmentId) {
            throw new common_1.BadRequestException('This order has an active courier booking. Cancel the courier (or Cancel order) first. Use Courier Unlink only if the parcel is already cancelled at Pathao/Carrybee.');
        }
        await this.prisma.$transaction(async (tx) => {
            if (existing.stockDeductedAt) {
                const restockLines = existing.lineItems
                    .map((l) => {
                    const already = l.returnedQuantity ?? 0;
                    const qty = Math.max(0, l.quantity - already);
                    return {
                        productId: l.productId,
                        variantId: l.variantId,
                        quantity: qty,
                        productName: l.productName,
                    };
                })
                    .filter((l) => l.quantity > 0);
                if (restockLines.length > 0) {
                    await this.inventory.applyOrderStockDeltas(tx, organizationId, restockLines, {
                        sign: 1,
                        orderNumber: existing.orderNumber,
                        orderId: existing.id,
                        actor: { userId: actor.userId, name: actor.name },
                        warehouseId: existing.fulfillmentWarehouseId ?? undefined,
                    });
                }
            }
            await tx.order.update({
                where: { id: existing.id },
                data: {
                    deletedAt: new Date(),
                    stockDeductedAt: existing.stockDeductedAt
                        ? null
                        : existing.stockDeductedAt,
                    stockRestockedOnDelete: Boolean(existing.stockDeductedAt),
                    activities: {
                        create: {
                            organizationId,
                            type: 'note',
                            label: 'Order moved to recycle bin',
                            description: existing.stockDeductedAt
                                ? 'Soft-deleted and stock restocked'
                                : 'Soft-deleted',
                            actorUserId: actor.userId ?? null,
                            actorName: actor.name ?? null,
                        },
                    },
                },
            });
        });
        this.orderRealtime.publish(organizationId, {
            reason: 'deleted',
            orderId: existing.id,
            status: existing.status,
        });
        clearNavStatusCountCache(organizationId);
        return { ok: true };
    }
    /** Incomplete page bulk delete → recycle bin. Only Incomplete orders are touched. */
    async bulkDeleteIncomplete(organizationId, ids, actor) {
        const unique = [
            ...new Set(ids.map((id) => id.trim()).filter(Boolean)),
        ].slice(0, 200);
        const rows = await this.prisma.order.findMany({
            where: { organizationId, id: { in: unique }, deletedAt: null },
            select: { id: true, status: true },
        });
        const byId = new Map(rows.map((row) => [row.id, row]));
        const skipped = [];
        let deleted = 0;
        for (const id of unique) {
            const row = byId.get(id);
            if (!row) {
                skipped.push({ id, reason: 'Order not found' });
                continue;
            }
            if (row.status !== types_1.INCOMPLETE_ORDER_STATUS) {
                skipped.push({ id, reason: 'Not an Incomplete order' });
                continue;
            }
            try {
                await this.softDelete(organizationId, id, actor);
                deleted += 1;
            }
            catch (error) {
                skipped.push({
                    id,
                    reason: error instanceof Error ? error.message : 'Delete failed',
                });
            }
        }
        clearNavStatusCountCache(organizationId);
        return { deleted, skipped };
    }
    async restoreDeleted(organizationId, orderId, actor) {
        const existing = await this.prisma.order.findFirst({
            where: { organizationId, id: orderId, deletedAt: { not: null } },
            include: { lineItems: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Deleted order not found');
        const needsRehold = existing.stockRestockedOnDelete &&
            !existing.stockDeductedAt &&
            (STOCK_CUT_ON_ENTER_STATUSES.has(existing.status) ||
                STOCK_KEEP_DEDUCTED_STATUSES.has(existing.status));
        if (needsRehold) {
            const warehouseId = await this.resolveFulfillmentWarehouseId(organizationId, existing, existing.fulfillmentWarehouseId ?? undefined);
            const cutLines = existing.lineItems
                .map((l) => {
                const already = l.returnedQuantity ?? 0;
                const qty = Math.max(0, l.quantity - already);
                return {
                    productId: l.productId,
                    variantId: l.variantId,
                    quantity: qty,
                    productName: l.productName,
                };
            })
                .filter((l) => l.quantity > 0);
            await this.prisma.$transaction(async (tx) => {
                if (cutLines.length > 0) {
                    await this.inventory.applyOrderStockDeltas(tx, organizationId, cutLines, {
                        sign: -1,
                        orderNumber: existing.orderNumber,
                        orderId: existing.id,
                        actor: { userId: actor.userId, name: actor.name },
                        warehouseId,
                    });
                }
                await tx.order.update({
                    where: { id: existing.id },
                    data: {
                        deletedAt: null,
                        stockDeductedAt: new Date(),
                        stockRestockedOnDelete: false,
                        fulfillmentWarehouseId: warehouseId,
                        activities: {
                            create: {
                                organizationId,
                                type: 'note',
                                label: 'Order restored from recycle bin',
                                description: 'Restored and stock re-held for fulfillment status',
                                actorUserId: actor.userId ?? null,
                                actorName: actor.name ?? null,
                            },
                        },
                    },
                });
            });
            this.orderRealtime.publish(organizationId, {
                reason: 'restored',
                orderId: existing.id,
                status: existing.status,
            });
            clearNavStatusCountCache(organizationId);
            return { ok: true };
        }
        await this.prisma.order.update({
            where: { id: existing.id },
            data: {
                deletedAt: null,
                stockRestockedOnDelete: false,
                activities: {
                    create: {
                        organizationId,
                        type: 'note',
                        label: 'Order restored from recycle bin',
                        actorUserId: actor.userId ?? null,
                        actorName: actor.name ?? null,
                    },
                },
            },
        });
        this.orderRealtime.publish(organizationId, {
            reason: 'restored',
            orderId: existing.id,
            status: existing.status,
        });
        clearNavStatusCountCache(organizationId);
        return { ok: true };
    }
    async purgeDeleted(organizationId, orderId) {
        const existing = await this.prisma.order.findFirst({
            where: { organizationId, id: orderId, deletedAt: { not: null } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Deleted order not found');
        await this.prisma.order.delete({ where: { id: existing.id } });
        return { ok: true };
    }
    recycleRetentionCutoff(now = new Date()) {
        const cutoff = new Date(now);
        cutoff.setDate(cutoff.getDate() - 30);
        return cutoff;
    }
    /** Hard-delete soft-deleted orders older than the 30-day recycle window. */
    async purgeExpiredRecycleOrders(organizationId) {
        const result = await this.prisma.order.deleteMany({
            where: {
                ...(organizationId ? { organizationId } : {}),
                deletedAt: { not: null, lt: this.recycleRetentionCutoff() },
            },
        });
        return result.count;
    }
    async listDeletedForRecycleBin(organizationId, opts = {}) {
        await this.purgeExpiredRecycleOrders(organizationId);
        const page = Math.max(1, opts.page ?? 1);
        const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 20));
        const where = {
            organizationId,
            deletedAt: {
                not: null,
                gte: this.recycleRetentionCutoff(),
            },
            ...(opts.search?.trim()
                ? {
                    OR: [
                        {
                            orderNumber: {
                                contains: opts.search.trim(),
                                mode: 'insensitive',
                            },
                        },
                        {
                            customerName: {
                                contains: opts.search.trim(),
                                mode: 'insensitive',
                            },
                        },
                        {
                            customerPhone: {
                                contains: opts.search.trim(),
                                mode: 'insensitive',
                            },
                        },
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.order.count({ where }),
            this.prisma.order.findMany({
                where,
                orderBy: { deletedAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
                select: {
                    id: true,
                    orderNumber: true,
                    customerName: true,
                    customerPhone: true,
                    status: true,
                    createdByName: true,
                    deletedAt: true,
                },
            }),
        ]);
        return { rows, total, page, pageSize };
    }
    async bulkRestoreDeleted(organizationId, ids, actor) {
        let restored = 0;
        let failed = 0;
        for (const id of [...new Set(ids.map((x) => x.trim()).filter(Boolean))].slice(0, 200)) {
            try {
                await this.restoreDeleted(organizationId, id, actor);
                restored += 1;
            }
            catch {
                failed += 1;
            }
        }
        clearNavStatusCountCache(organizationId);
        return { restored, failed };
    }
    async bulkPurgeDeleted(organizationId, ids) {
        let purged = 0;
        let failed = 0;
        for (const id of [...new Set(ids.map((x) => x.trim()).filter(Boolean))].slice(0, 200)) {
            try {
                await this.purgeDeleted(organizationId, id);
                purged += 1;
            }
            catch {
                failed += 1;
            }
        }
        return { purged, failed };
    }
    /**
     * First staff open of order detail → list single ✓ + Activity "Viewed by".
     * Returns true when this call was the first open.
     */
    async markMemberOpened(organizationId, orderId, actor) {
        const result = await this.prisma.order.updateMany({
            where: {
                id: orderId,
                organizationId,
                memberOpenedAt: null,
            },
            data: { memberOpenedAt: new Date() },
        });
        if (result.count === 0)
            return false;
        if (actor?.userId) {
            const name = (0, order_activity_service_1.memberActivityDisplayName)(actor.name);
            await this.orderActivity.record({
                organizationId,
                orderId,
                type: 'note',
                label: `Viewed by (${name})`,
                description: 'Opened this order for the first time',
                actorUserId: actor.userId,
                actorName: actor.name ?? null,
            });
        }
        this.orderRealtime.publish(organizationId, {
            reason: 'updated',
            orderId,
        });
        return true;
    }
    /** Staff saved a real change → list shows double ✓✓. */
    async markMemberEdited(organizationId, orderId) {
        const now = new Date();
        await this.prisma.order.updateMany({
            where: { id: orderId, organizationId },
            data: {
                memberEditedAt: now,
                memberOpenedAt: now, // edited implies opened
            },
        });
        this.orderRealtime.publish(organizationId, {
            reason: 'updated',
            orderId,
        });
    }
    /** Record a detail-page client action (WhatsApp / print / phone copy) in Activity. */
    async recordClientActivity(organizationId, idOrNumber, action, actor, description) {
        const order = await this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
                deletedAt: null,
            },
            select: { id: true },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        const meta = order_activity_service_1.ORDER_CLIENT_ACTIVITY_LABELS[action];
        await this.orderActivity.record({
            organizationId,
            orderId: order.id,
            type: meta.type,
            label: meta.label,
            description: description?.trim() || undefined,
            actorUserId: actor.userId ?? null,
            actorName: actor.name ?? null,
        });
        if (actor.userId) {
            await this.markMemberEdited(organizationId, order.id);
        }
        return this.getById(organizationId, order.id);
    }
    async update(organizationId, idOrNumber, input, actor, opts) {
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            include: { lineItems: true, activities: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        // Drop form-default no-ops so Activity / DB stay honest.
        if (input.courierDeliveryType !== undefined &&
            !existing.courierDeliveryType &&
            input.courierDeliveryType === 'normal') {
            input = { ...input, courierDeliveryType: undefined };
        }
        // Ignore Area when payload just copied District over a more specific saved area
        // (e.g. Sylhet Sadar → Sylhet from the District form field).
        if (input.shippingArea !== undefined &&
            input.district !== undefined &&
            existing.shippingArea?.trim() &&
            input.shippingArea.trim() === input.district.trim() &&
            input.shippingArea.trim() !== existing.shippingArea.trim()) {
            input = { ...input, shippingArea: undefined };
        }
        const statusOnly = input.status !== undefined &&
            Object.entries(input).every(([key, value]) => key === 'status' ||
                key === 'followUpDate' ||
                key === 'statusReason' ||
                key === 'fulfillmentWarehouseId' ||
                value === undefined);
        if (existing.courierConsignmentId) {
            const blocked = COURIER_LOCKED_EDIT_FIELDS.filter((key) => input[key] !== undefined);
            if (blocked.length) {
                throw new common_1.BadRequestException('This order is with the courier and can no longer be edited.');
            }
        }
        if (statusOnly) {
            this.assertHoldRequiresFollowUpDate(input.status, input.followUpDate);
            return this.updateStatus(organizationId, existing.id, input.status, actor, {
                fulfillmentWarehouseId: input.fulfillmentWarehouseId ?? undefined,
                followUpDate: input.followUpDate,
                statusReason: input.statusReason,
                requireStatusReason: true,
            });
        }
        if (input.lineItems !== undefined && input.lineItems.length === 0) {
            throw new common_1.BadRequestException('At least one line item is required');
        }
        // Blocklist is re-checked when contact identity changes (not on pure status updates).
        const nextPhone = input.customerPhone?.trim() || existing.customerPhone;
        const nextAlt = input.altMobile !== undefined
            ? input.altMobile?.trim() || null
            : existing.altMobile;
        const skipBlockCheck = opts?.allowBlockedIncomplete &&
            existing.status === types_1.INCOMPLETE_ORDER_STATUS &&
            (input.status === undefined || input.status === types_1.INCOMPLETE_ORDER_STATUS);
        if (!skipBlockCheck &&
            (input.customerPhone !== undefined || input.altMobile !== undefined)) {
            await this.securityBlocks.assertNotBlocked(organizationId, {
                phone: nextPhone,
                altMobile: nextAlt,
                ip: existing.clientIp,
            });
        }
        if ((input.attachmentNames !== undefined ||
            input.attachmentUrls !== undefined) &&
            (input.attachmentNames?.length ?? 0) !==
                (input.attachmentUrls?.length ?? 0)) {
            throw new common_1.BadRequestException('attachmentNames and attachmentUrls length must match');
        }
        if (input.source) {
            const options = await this.getFormOptions(organizationId);
            if (!options.sources.some((s) => s.value === input.source)) {
                throw new common_1.BadRequestException(`Invalid order source: ${input.source}`);
            }
        }
        let nextFulfillmentWarehouseId = undefined;
        if (input.fulfillmentWarehouseId !== undefined) {
            if (existing.stockDeductedAt &&
                (input.fulfillmentWarehouseId ?? null) !==
                    existing.fulfillmentWarehouseId) {
                throw new common_1.BadRequestException('Cannot change fulfillment warehouse after stock was deducted');
            }
            if (input.fulfillmentWarehouseId === null ||
                input.fulfillmentWarehouseId === '') {
                nextFulfillmentWarehouseId = null;
            }
            else {
                await this.assertActiveWarehouse(organizationId, input.fulfillmentWarehouseId.trim());
                nextFulfillmentWarehouseId = input.fulfillmentWarehouseId.trim();
            }
        }
        // Single-warehouse auto-default on first open: save id only, no Edited-by noise.
        const quietFulfillmentDefault = Boolean(input.quietFulfillmentDefault) &&
            nextFulfillmentWarehouseId !== undefined &&
            nextFulfillmentWarehouseId !== null &&
            !existing.fulfillmentWarehouseId &&
            !existing.stockDeductedAt;
        let lineRows;
        if (input.lineItems) {
            lineRows = input.lineItems.map((line) => {
                const qty = Math.max(1, Math.floor(line.quantity));
                const unitPrice = Number(line.unitPrice) || 0;
                const discount = Number(line.discount ?? 0) || 0;
                return {
                    productId: line.productId ?? null,
                    variantId: line.variantId ?? null,
                    productName: line.productName,
                    variationLabel: line.variationLabel ?? null,
                    sku: line.sku ?? null,
                    quantity: qty,
                    unitPrice,
                    discount,
                    lineTotal: Math.max(0, qty * unitPrice - discount),
                };
            });
        }
        const subtotal = lineRows
            ? lineRows.reduce((sum, l) => sum + l.lineTotal, 0)
            : existing.subtotal;
        const discount = input.discount !== undefined
            ? Number(input.discount) || 0
            : existing.discount;
        const deliveryCharge = input.deliveryCharge !== undefined
            ? Number(input.deliveryCharge) || 0
            : existing.deliveryCharge;
        const amount = Math.max(0, subtotal - discount + deliveryCharge);
        const paidAmount = input.paidAmount !== undefined
            ? Number(input.paidAmount) || 0
            : existing.paidAmount;
        const paymentMethod = input.paymentMethod !== undefined
            ? input.paymentMethod?.trim() || null
            : existing.paymentMethod;
        const paymentStatus = this.resolvePaymentStatus(input.paymentStatus, paymentMethod, paidAmount, amount);
        const addressForDistrict = input.shippingAddress !== undefined
            ? input.shippingAddress
            : existing.shippingAddress;
        const districtInput = input.district !== undefined ? input.district : existing.district;
        const resolvedDistrict = input.district !== undefined || input.shippingAddress !== undefined
            ? (0, address_location_1.districtForForm)(districtInput, addressForDistrict, input.shippingArea ?? existing.shippingArea) || null
            : undefined;
        const shippingArea = (resolvedDistrict &&
            (0, address_location_1.isUnknownPlace)(input.district?.trim() || input.shippingArea?.trim() || '')
            ? resolvedDistrict
            : '') ||
            input.district?.trim() ||
            input.shippingArea?.trim() ||
            existing.shippingArea;
        const nextLinesForFlags = (lineRows ??
            existing.lineItems.map((l) => ({
                productId: l.productId,
                variantId: l.variantId,
                sku: l.sku,
                quantity: l.quantity,
                unitPrice: l.unitPrice,
            })));
        const nextIncentiveFlags = lineRows ||
            input.discount !== undefined ||
            input.deliveryCharge !== undefined
            ? this.deriveInboundIncentiveFlags({
                source: existing.source,
                snapshot: existing
                    .inboundOriginalSnapshot,
                nextLines: nextLinesForFlags,
                nextAmount: amount,
            })
            : undefined;
        const prevFlags = existing
            .incentiveFlags;
        const eventCreditAdds = [];
        const isStaffForCredits = Boolean(actor.userId?.trim());
        if (isStaffForCredits && nextIncentiveFlags) {
            const at = new Date().toISOString();
            const actorUser = actor.userId
                ? await this.prisma.user.findFirst({
                    where: { id: actor.userId, organizationId },
                    select: { teamId: true, team: { select: { name: true } } },
                })
                : null;
            const teamId = actorUser?.teamId ?? null;
            const teamName = actorUser?.team?.name?.trim() || null;
            if (nextIncentiveFlags.crossSell && !prevFlags?.crossSell) {
                eventCreditAdds.push({
                    userId: actor.userId ?? null,
                    agentName: actor.name?.trim() || 'Member',
                    at,
                    kind: 'cross_sell',
                    teamId,
                    teamName,
                });
            }
            if (nextIncentiveFlags.upsell && !prevFlags?.upsell) {
                eventCreditAdds.push({
                    userId: actor.userId ?? null,
                    agentName: actor.name?.trim() || 'Member',
                    at,
                    kind: 'upsell',
                    teamId,
                    teamName,
                });
            }
        }
        if (input.orderTag !== undefined) {
            await this.assertCanSetSurveyCompletedTag(organizationId, actor, input.orderTag, existing.orderTag);
            if ((0, types_1.isSurveyCompletedOrderTag)(input.orderTag) &&
                !(0, types_1.isSurveyCompletedOrderTag)(existing.orderTag)) {
                const surveyAdds = await this.buildSurveyEventCredit(organizationId, actor, existing
                    .incentiveEventCredits);
                if (surveyAdds?.length)
                    eventCreditAdds.push(...surveyAdds);
            }
        }
        const nextEventCredits = eventCreditAdds.length > 0
            ? this.appendIncentiveEventCredits(existing
                .incentiveEventCredits, eventCreditAdds)
            : undefined;
        const nextAssignedUserId = input.assignedUserId !== undefined
            ? input.assignedUserId
            : existing.assignedUserId;
        const nextAssignedAgentName = input.assignedAgentName !== undefined
            ? input.assignedAgentName
            : existing.assignedAgentName;
        const updateTeamByUserId = await this.resolveUserTeamMap(organizationId, [
            nextAssignedUserId,
            existing
                .logisticAssignedUserId,
            existing.orderCreditUserId,
            actor.userId,
        ]);
        const nextEmployeeTouches = this.buildEmployeeTouches({
            assignedUserId: nextAssignedUserId,
            assignedAgentName: nextAssignedAgentName,
            logisticAssignedUserId: existing.logisticAssignedUserId,
            logisticAssignedAgentName: existing.logisticAssignedAgentName,
            orderCreditUserId: existing.orderCreditUserId,
            orderCreditAgentName: existing.orderCreditAgentName,
            eventCredits: nextEventCredits ??
                this.readIncentiveEventCredits(existing
                    .incentiveEventCredits),
            teamByUserId: updateTeamByUserId,
        });
        const activityCreates = [];
        const actorFields = {
            actorUserId: actor.userId ?? null,
            actorName: actor.name ?? null,
        };
        // Staff-only Activity: website/customer sync has no userId — skip (keep Order created).
        const isStaffActor = Boolean(actor.userId?.trim());
        const editedByLabel = `Edited by (${(0, order_activity_service_1.memberActivityDisplayName)(actor.name)})`;
        if (isStaffActor &&
            input.notes !== undefined &&
            input.notes !== (existing.notes ?? '')) {
            activityCreates.push({
                organizationId,
                type: 'note',
                label: 'Note updated',
                description: input.notes?.trim() || undefined,
                ...actorFields,
            });
        }
        if (isStaffActor &&
            input.assignedAgentName !== undefined &&
            input.assignedAgentName !== (existing.assignedAgentName ?? '')) {
            activityCreates.push({
                organizationId,
                type: 'assigned',
                label: 'Assignee updated',
                description: input.assignedAgentName?.trim() || 'Unassigned',
                ...actorFields,
            });
        }
        const warehouseIdsForLabel = [
            existing.fulfillmentWarehouseId,
            nextFulfillmentWarehouseId,
        ].filter((id) => Boolean(id));
        const warehouseNameById = new Map();
        if (warehouseIdsForLabel.length > 0) {
            const warehouses = await this.prisma.warehouse.findMany({
                where: {
                    organizationId,
                    id: { in: [...new Set(warehouseIdsForLabel)] },
                },
                select: { id: true, name: true },
            });
            for (const w of warehouses)
                warehouseNameById.set(w.id, w.name);
        }
        const warehouseLabel = (id) => {
            if (!id)
                return '';
            return warehouseNameById.get(id) || id;
        };
        const fieldDiff = (0, order_activity_service_1.describeFieldChanges)({
            customerName: existing.customerName,
            customerPhone: existing.customerPhone,
            customerEmail: existing.customerEmail ?? '',
            altMobile: existing.altMobile ?? '',
            shippingAddress: existing.shippingAddress,
            shippingArea: existing.shippingArea,
            district: existing.district ?? '',
            source: existing.source,
            paymentMethod: existing.paymentMethod ?? '',
            paymentStatus: existing.paymentStatus,
            deliveryCharge: existing.deliveryCharge,
            discount: existing.discount,
            paidAmount: existing.paidAmount,
            amount: existing.amount,
            customerNote: existing.customerNote ?? '',
            courierNote: existing.courierNote ?? '',
            packingNote: existing.packingNote ?? '',
            referenceNo: existing.referenceNo ?? '',
            skipFollowup: existing.skipFollowup,
            couponCode: existing.couponCode ?? '',
            customerTag: existing.customerTag ?? '',
            orderTag: existing.orderTag ?? '',
            fulfillmentWarehouseId: warehouseLabel(existing.fulfillmentWarehouseId),
            courierWeightKg: existing.courierWeightKg ?? null,
            courierDeliveryType: existing.courierDeliveryType ?? null,
            pathaoCity: existing.pathaoCity ?? '',
            pathaoZone: existing.pathaoZone ?? '',
            pathaoArea: existing.pathaoArea ?? '',
            carrybeeCity: existing.carrybeeCity ?? '',
            carrybeeZone: existing.carrybeeZone ?? '',
            carrybeeArea: existing.carrybeeArea ?? '',
            utmSource: existing.utmSource ?? '',
            utmCampaign: existing.utmCampaign ?? '',
            attachments: (existing.attachmentNames ?? []).join(', '),
        }, {
            ...(input.customerName !== undefined
                ? { customerName: input.customerName.trim() }
                : {}),
            ...(input.customerPhone !== undefined
                ? { customerPhone: input.customerPhone.trim() }
                : {}),
            ...(input.customerEmail !== undefined
                ? { customerEmail: input.customerEmail.trim() || '' }
                : {}),
            ...(input.altMobile !== undefined
                ? { altMobile: input.altMobile.trim() || '' }
                : {}),
            ...(input.shippingAddress !== undefined
                ? { shippingAddress: input.shippingAddress.trim() }
                : {}),
            ...(input.district !== undefined || input.shippingArea !== undefined
                ? {
                    shippingArea,
                    district: resolvedDistrict !== undefined
                        ? (resolvedDistrict ?? '')
                        : (existing.district ?? ''),
                }
                : {}),
            ...(input.source !== undefined ? { source: input.source } : {}),
            ...(input.paymentMethod !== undefined
                ? { paymentMethod: paymentMethod ?? '' }
                : {}),
            ...(input.paymentStatus !== undefined ||
                input.paymentMethod !== undefined ||
                input.paidAmount !== undefined
                ? { paymentStatus }
                : {}),
            ...(input.deliveryCharge !== undefined ? { deliveryCharge } : {}),
            ...(input.discount !== undefined || lineRows ? { discount } : {}),
            ...(input.paidAmount !== undefined ? { paidAmount } : {}),
            ...(lineRows ||
                input.discount !== undefined ||
                input.deliveryCharge !== undefined
                ? { amount }
                : {}),
            ...(input.customerNote !== undefined
                ? { customerNote: input.customerNote.trim() || '' }
                : {}),
            ...(input.courierNote !== undefined
                ? { courierNote: input.courierNote.trim() || '' }
                : {}),
            ...(input.packingNote !== undefined
                ? { packingNote: input.packingNote.trim() || '' }
                : {}),
            ...(input.referenceNo !== undefined
                ? { referenceNo: input.referenceNo.trim() || '' }
                : {}),
            ...(input.skipFollowup !== undefined
                ? { skipFollowup: Boolean(input.skipFollowup) }
                : {}),
            ...(input.couponCode !== undefined
                ? { couponCode: input.couponCode.trim() || '' }
                : {}),
            ...(input.customerTag !== undefined
                ? { customerTag: input.customerTag.trim() || '' }
                : {}),
            ...(input.orderTag !== undefined
                ? { orderTag: input.orderTag.trim() || '' }
                : {}),
            ...(nextFulfillmentWarehouseId !== undefined
                ? {
                    fulfillmentWarehouseId: warehouseLabel(nextFulfillmentWarehouseId),
                }
                : {}),
            ...(input.courierWeightKg !== undefined
                ? {
                    courierWeightKg: input.courierWeightKg === null
                        ? null
                        : Math.max(0.1, Number(input.courierWeightKg)),
                }
                : {}),
            ...(input.courierDeliveryType !== undefined
                ? {
                    courierDeliveryType: input.courierDeliveryType === 'express' ||
                        input.courierDeliveryType === 'normal'
                        ? input.courierDeliveryType
                        : null,
                }
                : {}),
            ...(input.pathaoCity !== undefined
                ? { pathaoCity: input.pathaoCity.trim() || '' }
                : {}),
            ...(input.pathaoZone !== undefined
                ? { pathaoZone: input.pathaoZone.trim() || '' }
                : {}),
            ...(input.pathaoArea !== undefined
                ? { pathaoArea: input.pathaoArea.trim() || '' }
                : {}),
            ...(input.carrybeeCity !== undefined
                ? { carrybeeCity: input.carrybeeCity.trim() || '' }
                : {}),
            ...(input.carrybeeZone !== undefined
                ? { carrybeeZone: input.carrybeeZone.trim() || '' }
                : {}),
            ...(input.carrybeeArea !== undefined
                ? { carrybeeArea: input.carrybeeArea.trim() || '' }
                : {}),
            ...(input.utmSource !== undefined
                ? { utmSource: input.utmSource.trim() || '' }
                : {}),
            ...(input.utmCampaign !== undefined
                ? { utmCampaign: input.utmCampaign.trim() || '' }
                : {}),
            ...(input.attachmentNames !== undefined
                ? { attachments: input.attachmentNames.join(', ') }
                : {}),
        }, {
            customerName: 'Customer name',
            customerPhone: 'Phone',
            customerEmail: 'Email',
            altMobile: 'Alt mobile',
            shippingAddress: 'Address',
            shippingArea: 'Area',
            district: 'District',
            source: 'Source',
            paymentMethod: 'Payment method',
            paymentStatus: 'Payment status',
            deliveryCharge: 'Delivery charge',
            discount: 'Discount',
            paidAmount: 'Paid amount',
            amount: 'Order total',
            customerNote: 'Customer note',
            courierNote: 'Courier note',
            packingNote: 'Packing note',
            referenceNo: 'Reference',
            skipFollowup: 'Skip follow-up',
            couponCode: 'Coupon',
            customerTag: 'Customer tag',
            orderTag: 'Order tag',
            fulfillmentWarehouseId: 'Warehouse',
            courierWeightKg: 'Courier weight',
            courierDeliveryType: 'Courier delivery type',
            pathaoCity: 'Pathao city',
            pathaoZone: 'Pathao zone',
            pathaoArea: 'Pathao area',
            carrybeeCity: 'Carrybee city',
            carrybeeZone: 'Carrybee zone',
            carrybeeArea: 'Carrybee area',
            utmSource: 'UTM source',
            utmCampaign: 'UTM campaign',
            attachments: 'Attachments',
        });
        if (isStaffActor && !quietFulfillmentDefault) {
            const editLines = [];
            if (fieldDiff)
                editLines.push(fieldDiff);
            if (lineRows) {
                const prevSummary = existing.lineItems
                    .map((l) => `${l.productName}${l.variationLabel ? ` (${l.variationLabel})` : ''} ×${l.quantity}`)
                    .join(', ');
                const nextSummary = lineRows
                    .map((l) => `${l.productName}${l.variationLabel ? ` (${l.variationLabel})` : ''} ×${l.quantity}`)
                    .join(', ');
                if (prevSummary !== nextSummary) {
                    editLines.push(`Products: ${prevSummary || '—'} → ${nextSummary || '—'}`);
                }
            }
            if (editLines.length) {
                activityCreates.push({
                    organizationId,
                    type: 'note',
                    label: editedByLabel,
                    description: editLines.join('\n'),
                    ...actorFields,
                });
            }
        }
        let statsCustomerId = null;
        const updated = await this.prisma.$transaction(async (tx) => {
            let nextStockDeductedAt = undefined;
            const warehouseForStock = nextFulfillmentWarehouseId !== undefined
                ? (nextFulfillmentWarehouseId ?? undefined)
                : (existing.fulfillmentWarehouseId ?? undefined);
            if (lineRows) {
                const stillNeedsStockHeld = STOCK_CUT_ON_ENTER_STATUSES.has(existing.status) ||
                    STOCK_KEEP_DEDUCTED_STATUSES.has(existing.status);
                if (existing.stockDeductedAt) {
                    const restockLines = existing.lineItems
                        .map((l) => {
                        const already = l.returnedQuantity ?? 0;
                        const qty = Math.max(0, l.quantity - already);
                        return {
                            productId: l.productId,
                            variantId: l.variantId,
                            quantity: qty,
                            productName: l.productName,
                        };
                    })
                        .filter((l) => l.quantity > 0);
                    if (restockLines.length > 0) {
                        await this.inventory.applyOrderStockDeltas(tx, organizationId, restockLines, {
                            sign: 1,
                            orderNumber: existing.orderNumber,
                            orderId: existing.id,
                            actor: { userId: actor.userId, name: actor.name },
                            warehouseId: existing.fulfillmentWarehouseId ?? undefined,
                        });
                    }
                    nextStockDeductedAt = null;
                }
                await tx.orderItem.deleteMany({ where: { orderId: existing.id } });
                await tx.orderItem.createMany({
                    data: lineRows.map((l) => ({
                        orderId: existing.id,
                        organizationId,
                        ...l,
                    })),
                });
                if (stillNeedsStockHeld) {
                    if (!warehouseForStock) {
                        throw new common_1.BadRequestException(FULFILLMENT_WAREHOUSE_REQUIRED_MSG);
                    }
                    await this.inventory.applyOrderStockDeltas(tx, organizationId, lineRows.map((l) => ({
                        productId: l.productId,
                        variantId: l.variantId,
                        quantity: l.quantity,
                        productName: l.productName,
                    })), {
                        sign: -1,
                        orderNumber: existing.orderNumber,
                        orderId: existing.id,
                        actor: { userId: actor.userId, name: actor.name },
                        warehouseId: warehouseForStock,
                    });
                    nextStockDeductedAt = new Date();
                }
            }
            const updated = await tx.order.update({
                where: { id: existing.id },
                data: {
                    ...(nextStockDeductedAt !== undefined
                        ? { stockDeductedAt: nextStockDeductedAt }
                        : {}),
                    ...(nextFulfillmentWarehouseId !== undefined
                        ? { fulfillmentWarehouseId: nextFulfillmentWarehouseId }
                        : {}),
                    customerName: input.customerName?.trim() ?? undefined,
                    customerPhone: input.customerPhone?.trim() ?? undefined,
                    customerEmail: input.customerEmail !== undefined
                        ? input.customerEmail.trim() || null
                        : undefined,
                    altMobile: input.altMobile !== undefined
                        ? input.altMobile.trim() || null
                        : undefined,
                    shippingAddress: input.shippingAddress?.trim() ?? undefined,
                    shippingArea: input.district || input.shippingArea ? shippingArea : undefined,
                    district: resolvedDistrict !== undefined ? resolvedDistrict : undefined,
                    source: input.source ?? undefined,
                    paymentStatus,
                    paymentMethod: input.paymentMethod !== undefined ? paymentMethod : undefined,
                    deliveryCharge: input.deliveryCharge !== undefined ? deliveryCharge : undefined,
                    discount: input.discount !== undefined || lineRows ? discount : undefined,
                    paidAmount: input.paidAmount !== undefined ? paidAmount : undefined,
                    amount: lineRows ||
                        input.discount !== undefined ||
                        input.deliveryCharge !== undefined
                        ? amount
                        : undefined,
                    subtotal: lineRows ? subtotal : undefined,
                    itemsCount: lineRows
                        ? lineRows.reduce((sum, l) => sum + l.quantity, 0)
                        : undefined,
                    notes: input.notes !== undefined ? input.notes.trim() || null : undefined,
                    customerNote: input.customerNote !== undefined
                        ? input.customerNote.trim() || null
                        : undefined,
                    courierNote: input.courierNote !== undefined
                        ? input.courierNote.trim() || null
                        : undefined,
                    packingNote: input.packingNote !== undefined
                        ? input.packingNote.trim() || null
                        : undefined,
                    referenceNo: input.referenceNo !== undefined
                        ? input.referenceNo.trim() || null
                        : undefined,
                    utmSource: input.utmSource !== undefined
                        ? input.utmSource.trim() || null
                        : undefined,
                    utmId: input.utmId !== undefined ? input.utmId.trim() || null : undefined,
                    utmContent: input.utmContent !== undefined
                        ? input.utmContent.trim() || null
                        : undefined,
                    utmCampaign: input.utmCampaign !== undefined
                        ? input.utmCampaign.trim() || null
                        : undefined,
                    courierWeightKg: input.courierWeightKg !== undefined
                        ? input.courierWeightKg === null
                            ? null
                            : Math.max(0.1, Number(input.courierWeightKg))
                        : undefined,
                    courierDeliveryType: input.courierDeliveryType !== undefined
                        ? input.courierDeliveryType === 'express' ||
                            input.courierDeliveryType === 'normal'
                            ? input.courierDeliveryType
                            : null
                        : undefined,
                    skipFollowup: input.skipFollowup !== undefined
                        ? Boolean(input.skipFollowup)
                        : undefined,
                    couponCode: input.couponCode !== undefined
                        ? input.couponCode.trim() || null
                        : undefined,
                    customerTag: input.customerTag !== undefined
                        ? input.customerTag.trim() || null
                        : undefined,
                    orderTag: input.orderTag !== undefined
                        ? input.orderTag.trim() || null
                        : undefined,
                    assignedAgentName: input.assignedAgentName !== undefined
                        ? input.assignedAgentName.trim() || null
                        : undefined,
                    assignedUserId: input.assignedUserId !== undefined
                        ? input.assignedUserId.trim() || null
                        : undefined,
                    incentiveFlags: nextIncentiveFlags === undefined
                        ? undefined
                        : nextIncentiveFlags === null
                            ? client_1.Prisma.DbNull
                            : nextIncentiveFlags,
                    ...(nextEventCredits
                        ? { incentiveEventCredits: nextEventCredits }
                        : {}),
                    employeeTouches: nextEmployeeTouches,
                    pathaoCity: input.pathaoCity !== undefined
                        ? input.pathaoCity.trim() || null
                        : undefined,
                    pathaoZone: input.pathaoZone !== undefined
                        ? input.pathaoZone.trim() || null
                        : undefined,
                    pathaoArea: input.pathaoArea !== undefined
                        ? input.pathaoArea.trim() || null
                        : undefined,
                    pathaoCityId: input.pathaoCityId !== undefined
                        ? input.pathaoCityId === null
                            ? null
                            : Math.floor(Number(input.pathaoCityId))
                        : undefined,
                    pathaoZoneId: input.pathaoZoneId !== undefined
                        ? input.pathaoZoneId === null
                            ? null
                            : Math.floor(Number(input.pathaoZoneId))
                        : undefined,
                    pathaoAreaId: input.pathaoAreaId !== undefined
                        ? input.pathaoAreaId === null
                            ? null
                            : Math.floor(Number(input.pathaoAreaId))
                        : undefined,
                    carrybeeCity: input.carrybeeCity !== undefined
                        ? input.carrybeeCity.trim() || null
                        : undefined,
                    carrybeeZone: input.carrybeeZone !== undefined
                        ? input.carrybeeZone.trim() || null
                        : undefined,
                    carrybeeArea: input.carrybeeArea !== undefined
                        ? input.carrybeeArea.trim() || null
                        : undefined,
                    carrybeeCityId: input.carrybeeCityId !== undefined
                        ? input.carrybeeCityId === null
                            ? null
                            : Math.floor(Number(input.carrybeeCityId))
                        : undefined,
                    carrybeeZoneId: input.carrybeeZoneId !== undefined
                        ? input.carrybeeZoneId === null
                            ? null
                            : Math.floor(Number(input.carrybeeZoneId))
                        : undefined,
                    carrybeeAreaId: input.carrybeeAreaId !== undefined
                        ? input.carrybeeAreaId === null
                            ? null
                            : Math.floor(Number(input.carrybeeAreaId))
                        : undefined,
                    attachmentNames: input.attachmentNames !== undefined
                        ? input.attachmentNames
                        : undefined,
                    attachmentUrls: input.attachmentUrls !== undefined
                        ? input.attachmentUrls
                        : undefined,
                    activities: activityCreates.length > 0
                        ? { create: activityCreates }
                        : undefined,
                    ...(isStaffActor && activityCreates.length > 0
                        ? {
                            memberEditedAt: new Date(),
                            ...(!existing
                                .memberOpenedAt
                                ? { memberOpenedAt: new Date() }
                                : {}),
                        }
                        : {}),
                },
                include: {
                    lineItems: { orderBy: { createdAt: 'asc' } },
                    activities: { orderBy: { createdAt: 'asc' } },
                    fulfillmentWarehouse: { select: { id: true, name: true } },
                },
            });
            // Keep buyer profile in sync so detail-page customer lookup does not
            // overwrite order fields with a stale CRM customer after reload.
            const touchedCustomer = input.customerName !== undefined ||
                input.customerPhone !== undefined ||
                input.customerEmail !== undefined ||
                input.altMobile !== undefined ||
                input.shippingAddress !== undefined ||
                input.district !== undefined ||
                input.customerNote !== undefined;
            const nextName = (input.customerName ?? updated.customerName).trim();
            const nextPhone = (input.customerPhone ?? updated.customerPhone).trim();
            if (touchedCustomer && nextName && nextPhone) {
                const customer = await this.customers.ensureFromOrder(organizationId, {
                    name: nextName,
                    phone: nextPhone,
                    email: input.customerEmail !== undefined
                        ? input.customerEmail
                        : updated.customerEmail,
                    altMobile: input.altMobile !== undefined
                        ? input.altMobile
                        : updated.altMobile,
                    district: updated.district,
                    area: updated.shippingArea,
                    address: input.shippingAddress !== undefined
                        ? input.shippingAddress
                        : updated.shippingAddress,
                    source: input.source ?? updated.source,
                    assignedAgentName: input.assignedAgentName !== undefined
                        ? input.assignedAgentName
                        : updated.assignedAgentName,
                    notes: input.customerNote !== undefined
                        ? input.customerNote
                        : updated.customerNote,
                }, tx);
                statsCustomerId = customer.id;
                if (updated.customerId !== customer.id) {
                    await tx.order.update({
                        where: { id: updated.id },
                        data: { customerId: customer.id },
                    });
                }
            }
            return updated;
        });
        if (statsCustomerId) {
            await this.customers.refreshStats(organizationId, statsCustomerId);
        }
        if (input.status && input.status !== existing.status) {
            this.assertHoldRequiresFollowUpDate(input.status, input.followUpDate);
            const detail = await this.updateStatus(organizationId, updated.id, input.status, actor, {
                followUpDate: input.followUpDate,
                statusReason: input.statusReason,
                requireStatusReason: true,
            });
            await this.orderPayments.ensureForOrder(organizationId, {
                id: updated.id,
                amount: updated.amount,
                paidAmount: updated.paidAmount,
                paymentStatus: updated.paymentStatus,
                paymentMethod: updated.paymentMethod,
            }, actor);
            return detail;
        }
        if (existing.status === 'hold' && input.followUpDate?.trim()) {
            const { noteLine } = this.parseFollowUpDateOrThrow(input.followUpDate);
            await this.upsertOrderFollowUpSchedule(organizationId, updated, input.followUpDate, actor);
            await this.orderActivity.record({
                organizationId,
                orderId: updated.id,
                type: 'note',
                label: 'Follow-up scheduled',
                description: noteLine,
                actorUserId: actor.userId ?? null,
                actorName: actor.name ?? null,
            });
            this.orderRealtime.publish(organizationId, {
                reason: 'updated',
                orderId: updated.id,
                status: updated.status,
            });
            return this.getById(organizationId, updated.id);
        }
        await this.orderPayments.ensureForOrder(organizationId, {
            id: updated.id,
            amount: updated.amount,
            paidAmount: updated.paidAmount,
            paymentStatus: updated.paymentStatus,
            paymentMethod: updated.paymentMethod,
        }, actor);
        this.orderRealtime.publish(organizationId, {
            reason: 'updated',
            orderId: updated.id,
            status: updated.status,
        });
        return this.toDetailEnriched(organizationId, updated);
    }
    /**
     * Hold inventory before calling a courier API (industry-standard: reserve → book).
     * Returns true when this call newly held stock (caller must release on abort).
     */
    async holdStockForCourierBook(organizationId, order, actor) {
        if (order.stockDeductedAt)
            return false;
        const warehouseId = await this.resolveFulfillmentWarehouseId(organizationId, order);
        await this.prisma.$transaction(async (tx) => {
            await this.inventory.applyOrderStockDeltas(tx, organizationId, order.lineItems.map((l) => ({
                productId: l.productId,
                variantId: l.variantId,
                quantity: l.quantity,
                productName: l.productName,
            })), {
                sign: -1,
                orderNumber: order.orderNumber,
                orderId: order.id,
                actor: { userId: actor.userId, name: actor.name },
                warehouseId,
            });
            await tx.order.update({
                where: { id: order.id },
                data: {
                    stockDeductedAt: new Date(),
                    fulfillmentWarehouseId: warehouseId,
                },
            });
        });
        return true;
    }
    /** Undo a pre-book stock hold when the courier API / CRM persist step fails. */
    async releaseStockForCourierBook(organizationId, order, actor) {
        await this.prisma.$transaction(async (tx) => {
            const fresh = await tx.order.findUnique({
                where: { id: order.id },
                select: { stockDeductedAt: true, fulfillmentWarehouseId: true },
            });
            if (!fresh?.stockDeductedAt)
                return;
            await this.inventory.applyOrderStockDeltas(tx, organizationId, order.lineItems.map((l) => ({
                productId: l.productId,
                variantId: l.variantId,
                quantity: l.quantity,
                productName: l.productName,
            })), {
                sign: 1,
                orderNumber: order.orderNumber,
                orderId: order.id,
                actor: { userId: actor.userId, name: actor.name },
                warehouseId: fresh.fulfillmentWarehouseId ??
                    order.fulfillmentWarehouseId ??
                    undefined,
            });
            await tx.order.update({
                where: { id: order.id },
                data: { stockDeductedAt: null },
            });
        });
    }
    /**
     * If CRM never saved the consignment, best-effort cancel the remote parcel and
     * release any stock we held in this attempt.
     */
    async compensateFailedCourierBook(organizationId, order, actor, opts) {
        const fresh = await this.prisma.order.findUnique({
            where: { id: order.id },
            select: { courierConsignmentId: true },
        });
        if (fresh?.courierConsignmentId)
            return;
        const remoteId = opts.remoteConsignmentId?.trim();
        if (remoteId) {
            try {
                if (opts.provider === 'pathao') {
                    await this.pathao.cancelOrder(organizationId, remoteId, 'CRM book aborted after courier accept');
                }
                else {
                    await this.carrybee.cancelOrder(organizationId, remoteId, 'CRM book aborted after courier accept');
                }
            }
            catch {
                // Pathao cancel may be Unauthorized on some accounts — stock still released below.
            }
        }
        if (opts.stockHeldNow) {
            try {
                await this.releaseStockForCourierBook(organizationId, order, actor);
            }
            catch {
                // Do not mask the original book error.
            }
        }
    }
    /** Persist last courier submit failure so list rows can highlight failed attempts. */
    async recordCourierSubmitFailure(orderId, organizationId, error, actor) {
        const message = (0, courier_book_error_util_1.formatCourierBookError)(error);
        try {
            const linked = await this.prisma.order.findUnique({
                where: { id: orderId },
                select: { courierConsignmentId: true },
            });
            if (linked?.courierConsignmentId)
                return;
            await this.prisma.order.update({
                where: { id: orderId },
                data: {
                    courierSubmitError: message,
                    courierSubmitFailedAt: new Date(),
                    activities: {
                        create: {
                            organizationId,
                            type: 'note',
                            label: 'Courier submit failed',
                            description: message,
                            actorUserId: actor?.userId ?? null,
                            actorName: actor?.name ?? null,
                        },
                    },
                },
            });
        }
        catch (persistError) {
            // Never mask the original book/validation failure with a secondary Prisma error.
            this.logger.warn(`recordCourierSubmitFailure skipped for ${orderId}: ${persistError instanceof Error
                ? persistError.message
                : String(persistError)}`);
            // Fallback when client is stale but DB columns exist (post migrate).
            try {
                await this.prisma.$executeRaw `
          UPDATE "Order"
          SET
            "courierSubmitError" = ${message},
            "courierSubmitFailedAt" = ${new Date()}
          WHERE id = ${orderId}
            AND "courierConsignmentId" IS NULL
        `;
            }
            catch (rawError) {
                this.logger.warn(`recordCourierSubmitFailure raw fallback failed for ${orderId}: ${rawError instanceof Error ? rawError.message : String(rawError)}`);
            }
        }
    }
    /**
     * Book order on Pathao sandbox/live.
     * amount_to_collect = due; success → status in_courier.
     * Flow: hold stock → remote book → persist → in_courier (no post-book stock surprise).
     */
    assertCourierBookable(order) {
        if (order.deletedAt) {
            throw new common_1.BadRequestException('Deleted orders cannot be booked — restore it first');
        }
        if (order.status === 'cancelled') {
            throw new common_1.BadRequestException('Cancelled orders cannot be booked');
        }
        if (order.status === types_1.INCOMPLETE_ORDER_STATUS) {
            throw new common_1.BadRequestException('Incomplete orders cannot be booked — move it to a confirmed status first');
        }
        if (order.courierConsignmentId) {
            throw new common_1.BadRequestException(`Already booked with ${order.courierProvider ?? 'courier'} (${order.courierConsignmentId})`);
        }
    }
    async bookWithPathao(organizationId, idOrNumber, actor, routingOverride, loadMemo) {
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            include: {
                lineItems: { orderBy: { createdAt: 'asc' } },
                activities: { orderBy: { createdAt: 'asc' } },
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        let stockHeldNow = false;
        let remoteConsignmentId = null;
        try {
            this.assertCourierBookable(existing);
            const address = existing.shippingAddress?.trim() ?? '';
            // Pathao accepts address-only booking (city/zone/area optional — API can auto-detect).
            if (address.length < 10) {
                throw new common_1.BadRequestException('Add a delivery address (min 10 characters) before booking with Pathao');
            }
            const phoneDigits = existing.customerPhone.replace(/\D/g, '');
            const phone = phoneDigits.length === 11
                ? phoneDigits
                : phoneDigits.length === 10
                    ? `0${phoneDigits}`
                    : phoneDigits.slice(-11);
            if (phone.length !== 11) {
                throw new common_1.BadRequestException('Customer phone must be an 11-digit Bangladesh number for Pathao');
            }
            const due = Math.max(0, existing.amount - (existing.paidAmount ?? 0));
            const itemQuantity = Math.max(1, existing.lineItems.reduce((sum, l) => sum + l.quantity, 0));
            const itemDescription = existing.lineItems
                .map((l) => l.variationLabel
                ? `${l.productName} (${l.variationLabel})`
                : l.productName)
                .slice(0, 5)
                .join(', ')
                .slice(0, 200);
            const itemWeightKg = await this.resolveCourierWeightKg(organizationId, existing);
            const deliveryType = this.resolvePathaoDeliveryType(existing
                .courierDeliveryType);
            const storeId = await this.pathao.resolveStoreId(organizationId);
            stockHeldNow = await this.holdStockForCourierBook(organizationId, existing, actor);
            const booked = await this.pathao.createOrder(organizationId, {
                storeId,
                merchantOrderId: existing.orderNumber,
                recipientName: existing.customerName.trim().slice(0, 100),
                recipientPhone: phone,
                recipientSecondaryPhone: (() => {
                    const alt = existing.altMobile?.replace(/\D/g, '') ?? '';
                    const normalized = alt.length === 11
                        ? alt
                        : alt.length === 10
                            ? `0${alt}`
                            : alt.slice(-11);
                    return normalized.length === 11 ? normalized : undefined;
                })(),
                recipientAddress: address.slice(0, 220),
                recipientCity: existing.pathaoCityId ?? undefined,
                recipientZone: existing.pathaoZoneId ?? undefined,
                recipientArea: existing.pathaoAreaId ?? undefined,
                deliveryType,
                specialInstruction: existing.courierNote?.trim() || undefined,
                itemQuantity,
                itemWeight: itemWeightKg,
                itemDescription: itemDescription || existing.orderNumber,
                amountToCollect: due,
            });
            remoteConsignmentId = booked.consignmentId;
            const mapped = await this.courierIntegrations.resolveStatusMapping(organizationId, 'pathao', booked.orderStatus || 'pending');
            const logistic = await this.logisticFieldsForBook(organizationId, existing, routingOverride, loadMemo);
            await this.prisma.order.update({
                where: { id: existing.id },
                data: {
                    courierProvider: 'pathao',
                    courierConsignmentId: booked.consignmentId,
                    courierTrackingCode: booked.consignmentId,
                    courierCollectAmount: due,
                    courierBookedAt: new Date(),
                    courierStatus: mapped.label,
                    courierStatusSlug: mapped.slug,
                    courierStatusSyncedAt: new Date(),
                    courierSubmitError: null,
                    courierSubmitFailedAt: null,
                    ...logistic,
                    activities: {
                        create: {
                            organizationId,
                            type: 'note',
                            label: 'Booked with Pathao',
                            description: `Consignment ${booked.consignmentId} · collect ৳${due}`,
                            actorUserId: actor.userId ?? null,
                            actorName: actor.name ?? null,
                        },
                    },
                },
            });
            // Stock already held — status move will not cut again.
            return this.updateStatus(organizationId, existing.id, 'in_courier', actor);
        }
        catch (error) {
            if (!existing.courierConsignmentId) {
                await this.compensateFailedCourierBook(organizationId, existing, actor, {
                    stockHeldNow,
                    provider: 'pathao',
                    remoteConsignmentId,
                });
                // "Already booked" is not a failed submit of an unbooked order.
                if (!(0, courier_book_error_util_1.isAlreadyBookedCourierError)(error)) {
                    await this.recordCourierSubmitFailure(existing.id, organizationId, error, actor);
                }
            }
            throw error;
        }
    }
    async syncPathaoStatus(organizationId, idOrNumber) {
        await this.pathaoSync.syncOrder(organizationId, idOrNumber);
        return this.getByIdOrNumber(organizationId, idOrNumber);
    }
    /**
     * Book order on Carrybee sandbox/live.
     * collectable_amount = due; success → status in_courier.
     * Flow: hold stock → remote book → persist → in_courier (no post-book stock surprise).
     */
    async bookWithCarrybee(organizationId, idOrNumber, actor, routingOverride, loadMemo) {
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            include: {
                lineItems: { orderBy: { createdAt: 'asc' } },
                activities: { orderBy: { createdAt: 'asc' } },
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        let stockHeldNow = false;
        let remoteConsignmentId = null;
        try {
            this.assertCourierBookable(existing);
            // Carrybee accepts address-only booking (city/zone optional — API auto-resolves).
            if (!existing.shippingAddress?.trim() ||
                existing.shippingAddress.trim().length < 10) {
                throw new common_1.BadRequestException('Shipping address must be at least 10 characters for Carrybee');
            }
            const phoneDigits = existing.customerPhone.replace(/\D/g, '');
            const phone = phoneDigits.length === 11
                ? phoneDigits
                : phoneDigits.length === 10
                    ? `0${phoneDigits}`
                    : phoneDigits.slice(-11);
            if (phone.length !== 11) {
                throw new common_1.BadRequestException('Customer phone must be an 11-digit Bangladesh number for Carrybee');
            }
            const due = Math.max(0, existing.amount - (existing.paidAmount ?? 0));
            const itemQuantity = Math.max(1, existing.lineItems.reduce((sum, l) => sum + l.quantity, 0));
            const itemDescription = existing.lineItems
                .map((l) => l.variationLabel
                ? `${l.productName} (${l.variationLabel})`
                : l.productName)
                .slice(0, 5)
                .join(', ')
                .slice(0, 200);
            const itemWeightKg = await this.resolveCourierWeightKg(organizationId, existing);
            const itemWeightGrams = Math.max(1, Math.round(itemWeightKg * 1000));
            const deliveryType = this.resolveCarrybeeDeliveryType(existing
                .courierDeliveryType);
            const storeId = await this.carrybee.assertStoreReady(organizationId);
            stockHeldNow = await this.holdStockForCourierBook(organizationId, existing, actor);
            const booked = await this.carrybee.createOrder(organizationId, {
                storeId,
                merchantOrderId: existing.orderNumber,
                recipientName: existing.customerName.trim().slice(0, 99),
                recipientPhone: phone,
                recipientSecondaryPhone: (() => {
                    const alt = existing.altMobile?.replace(/\D/g, '') ?? '';
                    const normalized = alt.length === 11
                        ? alt
                        : alt.length === 10
                            ? `0${alt}`
                            : alt.slice(-11);
                    return normalized.length === 11 ? normalized : undefined;
                })(),
                recipientAddress: existing.shippingAddress.trim().slice(0, 200),
                cityId: existing.carrybeeCityId ?? undefined,
                zoneId: existing.carrybeeZoneId ?? undefined,
                areaId: existing.carrybeeAreaId ?? undefined,
                deliveryType,
                specialInstruction: existing.courierNote?.trim() || undefined,
                itemQuantity,
                itemWeight: itemWeightGrams,
                productDescription: itemDescription || existing.orderNumber,
                collectableAmount: due,
            });
            remoteConsignmentId = booked.consignmentId;
            const mapped = await this.courierIntegrations.resolveStatusMapping(organizationId, 'carrybee', 'created');
            const logistic = await this.logisticFieldsForBook(organizationId, existing, routingOverride, loadMemo);
            await this.prisma.order.update({
                where: { id: existing.id },
                data: {
                    courierProvider: 'carrybee',
                    courierConsignmentId: booked.consignmentId,
                    courierTrackingCode: booked.consignmentId,
                    courierCollectAmount: due,
                    courierBookedAt: new Date(),
                    courierStatus: mapped.label,
                    courierStatusSlug: mapped.slug,
                    courierStatusSyncedAt: new Date(),
                    courierSubmitError: null,
                    courierSubmitFailedAt: null,
                    ...logistic,
                    activities: {
                        create: {
                            organizationId,
                            type: 'note',
                            label: 'Booked with Carrybee',
                            description: `Consignment ${booked.consignmentId} · collect ৳${due}`,
                            actorUserId: actor.userId ?? null,
                            actorName: actor.name ?? null,
                        },
                    },
                },
            });
            // Stock already held — status move will not cut again.
            return this.updateStatus(organizationId, existing.id, 'in_courier', actor);
        }
        catch (error) {
            if (!existing.courierConsignmentId) {
                await this.compensateFailedCourierBook(organizationId, existing, actor, {
                    stockHeldNow,
                    provider: 'carrybee',
                    remoteConsignmentId,
                });
                if (!(0, courier_book_error_util_1.isAlreadyBookedCourierError)(error)) {
                    await this.recordCourierSubmitFailure(existing.id, organizationId, error, actor);
                }
            }
            throw error;
        }
    }
    /**
     * Cancel remote Pathao/Carrybee consignment and clear local courier link.
     * Does not cancel the CRM order — use Cancel order for that.
     * If status is in_courier, moves back to confirmed so the order can be rebooked.
     */
    async cancelCourierShipment(organizationId, idOrNumber, actor, reason = 'Cancelled from CRM') {
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                deletedAt: null,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        if (!existing.courierConsignmentId || !existing.courierProvider) {
            throw new common_1.BadRequestException('No courier booking to cancel on this order');
        }
        const remote = await this.cancelRemoteCourierOrThrow(organizationId, existing, {
            reason,
        });
        await this.prisma.order.update({
            where: { id: existing.id },
            data: {
                ...this.courierClearFields(),
                activities: {
                    create: {
                        organizationId,
                        type: 'note',
                        label: 'Courier cancelled',
                        description: remote.consignmentId
                            ? `Cancelled ${remote.provider} consignment ${remote.consignmentId}`
                            : 'Courier consignment cancelled',
                        actorUserId: actor.userId ?? null,
                        actorName: actor.name ?? null,
                    },
                },
            },
        });
        if (existing.status === 'in_courier') {
            return this.updateStatus(organizationId, existing.id, 'confirmed', actor);
        }
        return this.getById(organizationId, existing.id);
    }
    /**
     * Clear local courier fields. Tries remote cancel first; force-clear only when
     * confirmRemoteCancelled is true (parcel already cancelled in courier panel).
     */
    async unlinkCourierShipment(organizationId, idOrNumber, actor, opts) {
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                deletedAt: null,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Order not found');
        const hadLink = Boolean(existing.courierProvider ||
            existing.courierConsignmentId ||
            existing.courierTrackingCode);
        if (!hadLink) {
            throw new common_1.BadRequestException('No courier link to unlink on this order');
        }
        const prev = [
            existing.courierProvider,
            existing.courierConsignmentId ?? existing.courierTrackingCode,
        ]
            .filter(Boolean)
            .join(' · ');
        let clearedAfterRemoteCancel = false;
        if (existing.courierConsignmentId && existing.courierProvider) {
            try {
                await this.cancelRemoteCourierOrThrow(organizationId, existing, {
                    reason: 'Unlinked from CRM',
                });
                clearedAfterRemoteCancel = true;
            }
            catch (error) {
                if (!opts?.confirmRemoteCancelled) {
                    const msg = error instanceof Error ? error.message : String(error);
                    throw new common_1.BadRequestException(`${msg} Use Cancel Courier to cancel the real shipment, or confirm the parcel is already cancelled in the courier panel to force-unlink.`);
                }
            }
        }
        else if (!opts?.confirmRemoteCancelled) {
            throw new common_1.BadRequestException('Confirm the parcel is already cancelled in the courier panel before force-unlinking a local-only link.');
        }
        await this.prisma.order.update({
            where: { id: existing.id },
            data: {
                ...this.courierClearFields(),
                activities: {
                    create: {
                        organizationId,
                        type: 'note',
                        label: clearedAfterRemoteCancel
                            ? 'Courier cancelled and unlinked'
                            : 'Courier force-unlinked',
                        description: clearedAfterRemoteCancel
                            ? prev
                                ? `Cancelled remotely then cleared local link (${prev}).`
                                : 'Cancelled remotely then cleared local courier link.'
                            : prev
                                ? `Force-cleared local link (${prev}). Remote cancel was skipped/failed — confirm parcel status in courier panel.`
                                : 'Force-cleared local courier link. Confirm parcel status in courier panel.',
                        actorUserId: actor.userId ?? null,
                        actorName: actor.name ?? null,
                    },
                },
            },
        });
        if (existing.status === 'in_courier' && clearedAfterRemoteCancel) {
            return this.updateStatus(organizationId, existing.id, 'confirmed', actor);
        }
        return this.getById(organizationId, existing.id);
    }
    courierClearFields() {
        return {
            courierProvider: null,
            courierConsignmentId: null,
            courierTrackingCode: null,
            courierCollectAmount: null,
            courierBookedAt: null,
            courierStatus: null,
            courierStatusSlug: null,
            courierStatusSyncedAt: null,
            courierSubmitError: null,
            courierSubmitFailedAt: null,
        };
    }
    /** Pathao: 48 = Normal, 12 = On Demand / Express. */
    resolvePathaoDeliveryType(value) {
        return value === 'express' ? 12 : 48;
    }
    /** Carrybee: 1 = Normal, 2 = Express (when supported). */
    resolveCarrybeeDeliveryType(value) {
        return value === 'express' ? 2 : 1;
    }
    /**
     * Package weight in kg: order override → sum(variant.weightKg × qty) → 0.5 minimum.
     */
    async resolveCourierWeightKg(organizationId, order) {
        const override = order.courierWeightKg;
        if (override != null && Number(override) > 0) {
            return Math.max(0.5, Number(override));
        }
        const variantIds = [
            ...new Set(order.lineItems
                .map((l) => l.variantId?.trim())
                .filter((id) => Boolean(id))),
        ];
        if (!variantIds.length)
            return 0.5;
        const variants = await this.prisma.productVariant.findMany({
            where: { organizationId, id: { in: variantIds } },
            select: { id: true, weightKg: true },
        });
        const weightById = new Map(variants.map((v) => [
            v.id,
            Number(v.weightKg ?? 0.5) || 0.5,
        ]));
        let total = 0;
        let matched = false;
        for (const line of order.lineItems) {
            const id = line.variantId?.trim();
            if (!id)
                continue;
            const unit = weightById.get(id);
            if (unit == null)
                continue;
            total += unit * Math.max(1, line.quantity);
            matched = true;
        }
        return Math.max(0.5, matched ? total : 0.5);
    }
    isRemoteCourierAlreadyGone(message) {
        return /already\s*cancel|not\s*found|does\s*not\s*exist|no longer|already\s*been\s*cancel/i.test(message);
    }
    isRemoteCourierCancelledStatus(status, slug) {
        return (0, pathao_status_defaults_1.isPathaoCancelledStatus)(status, slug);
    }
    async sleep(ms) {
        await new Promise((resolve) => setTimeout(resolve, ms));
    }
    /**
     * Pathao status can lag a second or two after cancel — poll briefly before failing.
     */
    async waitForPathaoCancelled(organizationId, consignmentId) {
        const delaysMs = [0, 700, 1500, 2500];
        let last = null;
        for (const delay of delaysMs) {
            if (delay > 0)
                await this.sleep(delay);
            last = await this.pathao.getOrderInfo(organizationId, consignmentId);
            if (this.isRemoteCourierCancelledStatus(last.orderStatus, last.orderStatusSlug)) {
                return last;
            }
        }
        throw new common_1.BadRequestException(`Pathao still shows “${last?.orderStatus || last?.orderStatusSlug || 'active'}” for ${consignmentId}. Cancel it in the Pathao panel, then use Unlink if needed.`);
    }
    async cancelRemoteCourierOrThrow(organizationId, order, opts) {
        const consignmentId = order.courierConsignmentId?.trim() ?? '';
        const provider = (order.courierProvider ?? '').trim().toLowerCase();
        if (!consignmentId || !provider) {
            throw new common_1.BadRequestException('No courier booking to cancel');
        }
        try {
            if (provider === 'pathao') {
                try {
                    await this.pathao.cancelOrder(organizationId, consignmentId, opts.reason);
                }
                catch (cancelErr) {
                    const cancelMsg = cancelErr instanceof Error ? cancelErr.message : String(cancelErr);
                    // Some Pathao apps return Unauthorized on cancel but the parcel may
                    // already be cancelled in the merchant panel — verify before failing.
                    if (/unauthorized/i.test(cancelMsg)) {
                        try {
                            await this.waitForPathaoCancelled(organizationId, consignmentId);
                            return { provider, consignmentId };
                        }
                        catch {
                            throw new common_1.BadRequestException(`Pathao cancel API Unauthorized for ${consignmentId}. If the parcel is already cancelled in the Pathao panel, use Unlink. Otherwise ask Pathao to enable cancel on your developer app.`);
                        }
                    }
                    throw cancelErr;
                }
                await this.waitForPathaoCancelled(organizationId, consignmentId);
            }
            else if (provider === 'carrybee') {
                await this.carrybee.cancelOrder(organizationId, consignmentId, opts.reason);
                try {
                    const details = await this.carrybee.getOrderDetails(organizationId, consignmentId);
                    if (details.transferStatus &&
                        !this.isRemoteCourierCancelledStatus(details.transferStatus)) {
                        throw new common_1.BadRequestException(`Carrybee still shows “${details.transferStatus}” for ${consignmentId}. Cancel it in the Carrybee panel, then use Unlink if needed.`);
                    }
                }
                catch (e) {
                    if (e instanceof common_1.BadRequestException)
                        throw e;
                    // Some Carrybee accounts omit status on cancel — accept API success.
                }
            }
            else {
                throw new common_1.BadRequestException(`Cannot cancel unsupported courier provider: ${provider}`);
            }
        }
        catch (e) {
            if (e instanceof common_1.BadRequestException)
                throw e;
            const msg = e instanceof Error ? e.message : String(e);
            if (!this.isRemoteCourierAlreadyGone(msg)) {
                throw new common_1.BadRequestException(`Courier cancel failed (${provider} ${consignmentId}): ${msg}. Cancel it in the courier panel, or use Courier Unlink only if it is already cancelled there.`);
            }
        }
        return { provider, consignmentId };
    }
    async syncCarrybeeStatus(organizationId, idOrNumber) {
        await this.carrybeeSync.syncOrder(organizationId, idOrNumber);
        return this.getByIdOrNumber(organizationId, idOrNumber);
    }
    resolvePaymentStatus(explicit, paymentMethod, paidAmount, amount) {
        if (explicit)
            return explicit;
        if (paymentMethod === 'paid' || (amount > 0 && paidAmount >= amount))
            return 'paid';
        if (paidAmount > 0)
            return 'partial';
        return 'cod';
    }
    /**
     * Next plain numeric order number (000001…).
     * Must run inside a transaction that already holds the org advisory lock.
     * Counts soft-deleted rows too — unique(organizationId, orderNumber) still
     * applies in the recycle bin, so reusing those numbers breaks Woo ingest.
     */
    async nextOrderNumber(organizationId, db = this.prisma) {
        await db.$executeRaw `
      SELECT pg_advisory_xact_lock(hashtext(${`laam-ord:${organizationId}`}))
    `;
        const rows = await db.$queryRaw `
      SELECT MAX(
        CASE
          WHEN o."orderNumber" ~ '^[0-9]+$'
          THEN CAST(o."orderNumber" AS BIGINT)
          ELSE NULL
        END
      ) AS "maxSeq"
      FROM "Order" o
      WHERE o."organizationId" = ${organizationId}
    `;
        const maxSeq = Number(rows[0]?.maxSeq ?? 0);
        const seq = Number.isFinite(maxSeq) && maxSeq > 0 ? maxSeq + 1 : 1;
        // 6 digits now; past 999999 padStart naturally grows (1000000, ...).
        return String(seq).padStart(6, '0');
    }
    /** BD phone formats that may appear on Order.customerPhone for one identity. */
    bdPhoneVariants(raw) {
        const key = (0, phone_util_1.normalizeBdPhone)(raw);
        if (!key)
            return raw.trim() ? [raw.trim()] : [];
        const out = new Set([key, raw.trim()]);
        if (key.length === 11 && key.startsWith('01')) {
            out.add(`880${key.slice(1)}`);
            out.add(`+880${key.slice(1)}`);
        }
        return [...out].filter(Boolean);
    }
    /**
     * Per-phone hints for Incomplete agents: last real order + any “not
     * conversion” (exclude) status order. Matched by normalized mobile.
     */
    async loadCustomerOrderHintsByPhones(organizationId, phones, excludeStatusSlugs) {
        const result = new Map();
        if (phones.length === 0)
            return result;
        const keyToRaws = new Map();
        const allVariants = new Set();
        for (const phone of phones) {
            const key = (0, phone_util_1.normalizeBdPhone)(phone);
            if (!key)
                continue;
            const list = keyToRaws.get(key) ?? [];
            list.push(phone);
            keyToRaws.set(key, list);
            for (const v of this.bdPhoneVariants(phone))
                allVariants.add(v);
        }
        const keys = [...keyToRaws.keys()];
        if (keys.length === 0)
            return result;
        const customers = await this.prisma.customer.findMany({
            where: { organizationId, phoneNormalized: { in: keys } },
            select: { id: true, phoneNormalized: true },
        });
        const customerIds = customers.map((c) => c.id);
        const customerKeyById = new Map(customers.map((c) => [c.id, c.phoneNormalized]));
        const exclude = [
            ...new Set(excludeStatusSlugs
                .map((s) => s.trim().toLowerCase())
                .filter((s) => s && s !== types_1.INCOMPLETE_ORDER_STATUS)),
        ];
        const related = await this.prisma.order.findMany({
            where: {
                organizationId,
                deletedAt: null,
                OR: [
                    ...(customerIds.length
                        ? [{ customerId: { in: customerIds } }]
                        : []),
                    ...(allVariants.size
                        ? [{ customerPhone: { in: [...allVariants] } }]
                        : []),
                ],
            },
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                status: true,
                customerPhone: true,
                customerId: true,
                createdAt: true,
                incompleteResolvedAt: true,
            },
            take: Math.min(2000, Math.max(200, keys.length * 40)),
        });
        const byKey = new Map();
        const resolveKey = (row) => {
            if (row.customerId) {
                const fromCustomer = customerKeyById.get(row.customerId);
                if (fromCustomer)
                    return fromCustomer;
            }
            return (0, phone_util_1.normalizeBdPhone)(row.customerPhone) || null;
        };
        for (const row of related) {
            const key = resolveKey(row);
            if (!key || !keyToRaws.has(key))
                continue;
            const status = row.status.trim().toLowerCase();
            const acc = byKey.get(key) ?? {};
            const isExclude = exclude.includes(status);
            const isIncomplete = status === types_1.INCOMPLETE_ORDER_STATUS;
            if (!isIncomplete && !isExclude && !acc.lastOrderedAt) {
                // Prefer convert/submit time when the row left Incomplete.
                acc.lastOrderedAt = row.incompleteResolvedAt ?? row.createdAt;
            }
            if (isExclude && !acc.notConversionStatus) {
                acc.notConversionStatus = status;
                acc.notConversionAt = row.createdAt;
            }
            byKey.set(key, acc);
        }
        for (const [key, raws] of keyToRaws) {
            const acc = byKey.get(key);
            if (!acc)
                continue;
            const hint = {
                lastOrderedAt: acc.lastOrderedAt?.toISOString(),
                notConversionStatus: acc.notConversionStatus,
            };
            for (const raw of raws)
                result.set(raw, hint);
        }
        return result;
    }
    async loadShopCourierByPhones(organizationId, phones) {
        const result = new Map();
        if (phones.length === 0)
            return result;
        const normalizedToRaw = new Map();
        for (const phone of phones) {
            const key = (0, phone_util_1.normalizeBdPhone)(phone);
            if (!key)
                continue;
            const list = normalizedToRaw.get(key) ?? [];
            list.push(phone);
            normalizedToRaw.set(key, list);
        }
        const keys = [...normalizedToRaw.keys()];
        if (keys.length === 0)
            return result;
        const customers = await this.prisma.customer.findMany({
            where: { organizationId, phoneNormalized: { in: keys } },
            select: { phoneNormalized: true, orderCount: true, deliveredCount: true },
        });
        for (const c of customers) {
            const shop = { to: c.orderCount, co: c.deliveredCount };
            for (const raw of normalizedToRaw.get(c.phoneNormalized) ?? []) {
                result.set(raw, shop);
            }
        }
        const missing = phones.filter((p) => !result.has(p));
        if (missing.length === 0)
            return result;
        const orders = await this.prisma.order.findMany({
            where: {
                organizationId,
                customerPhone: { in: missing },
                deletedAt: null,
            },
            select: { customerPhone: true, status: true },
        });
        const agg = new Map();
        for (const o of orders) {
            const cur = agg.get(o.customerPhone) ?? { to: 0, co: 0 };
            cur.to += 1;
            if (o.status === 'delivered' || o.status === 'completed')
                cur.co += 1;
            agg.set(o.customerPhone, cur);
        }
        for (const [phone, stats] of agg) {
            result.set(phone, stats);
        }
        for (const phone of missing) {
            if (!result.has(phone))
                result.set(phone, { to: 0, co: 0 });
        }
        return result;
    }
    async assertActiveWarehouse(organizationId, warehouseId) {
        const warehouse = await this.prisma.warehouse.findFirst({
            where: { id: warehouseId, organizationId, isActive: true },
            select: { id: true, name: true },
        });
        if (!warehouse) {
            throw new common_1.BadRequestException('Select a valid fulfillment warehouse');
        }
        return warehouse;
    }
    /**
     * Resolves warehouse for stock cut. Optional override is persisted when stock
     * has not been deducted yet. After deduction, warehouse is locked.
     * When no warehouse is set, org default warehouse is used (warehouse UI hidden).
     */
    async resolveFulfillmentWarehouseId(organizationId, order, override) {
        const trimmedOverride = override?.trim() || undefined;
        if (order.stockDeductedAt) {
            if (trimmedOverride &&
                order.fulfillmentWarehouseId &&
                trimmedOverride !== order.fulfillmentWarehouseId) {
                throw new common_1.BadRequestException('Cannot change fulfillment warehouse after stock was deducted');
            }
            if (order.fulfillmentWarehouseId) {
                return order.fulfillmentWarehouseId;
            }
            const fallback = await this.inventory.ensureDefaultWarehouseId(organizationId);
            return fallback;
        }
        const warehouseId = trimmedOverride ||
            order.fulfillmentWarehouseId ||
            (await this.inventory.ensureDefaultWarehouseId(organizationId));
        await this.assertActiveWarehouse(organizationId, warehouseId);
        return warehouseId;
    }
    toListItem(row, imageByProductId, courier, dates, courierShop, teamByUserId, teamNameById, customerOrderHint) {
        const incompleteAt = row.incompleteAt;
        return {
            id: row.id,
            orderNumber: row.orderNumber,
            status: row.status,
            customerName: row.customerName,
            customerPhone: row.customerPhone,
            source: row.source,
            itemsCount: row.itemsCount,
            amount: row.amount,
            paymentStatus: row.paymentStatus,
            assignedAgentName: row.assignedAgentName ?? undefined,
            assignedUserId: row.assignedUserId ?? undefined,
            logisticAssignedUserId: row
                .logisticAssignedUserId ?? undefined,
            logisticAssignedAgentName: row
                .logisticAssignedAgentName ?? undefined,
            shippingArea: row.shippingArea,
            incompleteReason: row.status === types_1.INCOMPLETE_ORDER_STATUS
                ? (row.incompleteReason ??
                    'other')
                : undefined,
            landingUrl: row.landingUrl?.trim() || undefined,
            externalStatus: row.externalStatus ?? undefined,
            incompleteAt: incompleteAt ? incompleteAt.toISOString() : undefined,
            customerLastOrderedAt: customerOrderHint?.lastOrderedAt,
            customerNotConversionStatus: customerOrderHint?.notConversionStatus,
            isNotConversion: customerOrderHint?.isNotConversion,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
            followUpDueAt: dates?.followUpDueAt,
            followUpSetAt: dates?.followUpSetAt,
            statusReason: row.statusReason ?? undefined,
            statusReasonLabel: row.statusReasonLabel ??
                undefined,
            courierBookedAt: row.courierBookedAt
                ? row.courierBookedAt.toISOString()
                : undefined,
            recoveredFromIncomplete: isRecoveredFromIncomplete(row),
            products: (row.lineItems ?? []).map((l) => ({
                name: l.productName,
                variationLabel: l.variationLabel ?? undefined,
                sku: l.sku ?? undefined,
                quantity: l.quantity,
                price: l.unitPrice,
                imageUrl: (l.productId && imageByProductId?.get(l.productId)) || undefined,
            })),
            shippingAddress: row.shippingAddress ?? row.shippingArea,
            subtotal: row.subtotal ?? row.amount,
            discount: row.discount ?? 0,
            paidAmount: row.paidAmount ?? 0,
            hasNote: Boolean(row.notes?.trim()),
            lastNotePreview: row.notes?.trim() || undefined,
            courierProvider: row.courierProvider ??
                undefined,
            courierStatus: row.courierStatus ?? undefined,
            courierStatusSlug: row.courierStatusSlug ??
                undefined,
            courierConsignmentId: row
                .courierConsignmentId ?? undefined,
            memberEngagement: (() => {
                const edited = row.memberEditedAt;
                const opened = row.memberOpenedAt;
                if (edited)
                    return 'edited';
                if (opened)
                    return 'opened';
                return undefined;
            })(),
            employeeTouches: this.resolveEmployeeTouchesForRow({
                assignedUserId: row
                    .assignedUserId,
                assignedAgentName: row.assignedAgentName,
                logisticAssignedUserId: row.logisticAssignedUserId,
                logisticAssignedAgentName: row.logisticAssignedAgentName,
                orderCreditUserId: row.orderCreditUserId,
                orderCreditAgentName: row.orderCreditAgentName,
                incentiveEventCredits: row
                    .incentiveEventCredits,
                employeeTouches: row
                    .employeeTouches,
            }, teamByUserId, teamNameById),
            courierSubmitFailed: Boolean(row
                .courierSubmitFailedAt ||
                row.courierSubmitError?.trim()),
            courierSubmitError: row.courierSubmitError?.trim() || undefined,
            fulfillmentWarehouseId: row
                .fulfillmentWarehouseId ??
                row
                    .fulfillmentWarehouse?.id ??
                undefined,
            fulfillmentWarehouseName: row
                .fulfillmentWarehouse?.name ?? undefined,
            stockDeducted: Boolean(row.stockDeductedAt),
            courierShop: courierShop ?? { to: 0, co: 0 },
            courier: courier ?? {
                to: 0,
                co: 0,
                su: 0,
                fa: 0,
                label: '—',
                percent: 0,
            },
        };
    }
    toDetail(row, imageByProductId, teamByUserId, teamNameById) {
        const names = row.attachmentNames ?? [];
        const urls = row.attachmentUrls ?? [];
        const attachments = urls.map((url, index) => ({
            id: `att-${row.id}-${index}`,
            url,
            name: names[index] || url.split('/').pop() || `Attachment ${index + 1}`,
        }));
        return {
            ...this.toListItem(row, undefined, undefined, undefined, undefined, teamByUserId, teamNameById),
            customerEmail: row.customerEmail ?? undefined,
            shippingAddress: row.shippingAddress ?? '',
            deliveryCharge: row.deliveryCharge,
            discount: row.discount,
            subtotal: row.subtotal,
            notes: stripSystemIngestNoteLines(row.notes),
            leadId: row.leadId ?? undefined,
            altMobile: row.altMobile ?? undefined,
            district: row.district ?? undefined,
            websiteStoreId: row.websiteStoreId ?? undefined,
            paymentMethod: row.paymentMethod ?? undefined,
            paidAmount: row.paidAmount ?? 0,
            couponCode: row.couponCode ?? undefined,
            referenceNo: row.referenceNo ?? undefined,
            skipFollowup: row.skipFollowup ?? false,
            customerNote: row.customerNote ?? undefined,
            courierNote: row.courierNote ?? undefined,
            packingNote: row.packingNote ?? undefined,
            customerTag: row.customerTag ?? undefined,
            orderTag: row.orderTag ?? undefined,
            utmSource: row.utmSource ?? undefined,
            utmId: row.utmId ?? undefined,
            utmContent: row.utmContent ?? undefined,
            utmCampaign: row.utmCampaign ?? undefined,
            utmMedium: row.utmMedium ?? undefined,
            landingUrl: row.landingUrl ?? undefined,
            referrerUrl: row.referrerUrl ?? undefined,
            incompleteAt: row.incompleteAt?.toISOString() ??
                undefined,
            courierWeightKg: row.courierWeightKg ??
                undefined,
            courierDeliveryType: (() => {
                const v = row
                    .courierDeliveryType;
                return v === 'express' || v === 'normal' ? v : undefined;
            })(),
            pathaoCity: row.pathaoCity ?? undefined,
            pathaoZone: row.pathaoZone ?? undefined,
            pathaoArea: row.pathaoArea ?? undefined,
            pathaoCityId: row.pathaoCityId ?? undefined,
            pathaoZoneId: row.pathaoZoneId ?? undefined,
            pathaoAreaId: row.pathaoAreaId ?? undefined,
            carrybeeCity: row.carrybeeCity ?? undefined,
            carrybeeZone: row.carrybeeZone ?? undefined,
            carrybeeArea: row.carrybeeArea ?? undefined,
            carrybeeCityId: row.carrybeeCityId ?? undefined,
            carrybeeZoneId: row.carrybeeZoneId ?? undefined,
            carrybeeAreaId: row.carrybeeAreaId ?? undefined,
            courierProvider: row.courierProvider ?? undefined,
            courierConsignmentId: row.courierConsignmentId ?? undefined,
            courierTrackingCode: row.courierTrackingCode ?? undefined,
            courierCollectAmount: row.courierCollectAmount ?? undefined,
            courierBookedAt: row.courierBookedAt?.toISOString(),
            courierStatus: row.courierStatus ?? undefined,
            courierStatusSlug: row.courierStatusSlug ?? undefined,
            courierStatusSyncedAt: row.courierStatusSyncedAt?.toISOString(),
            courierSubmitFailed: Boolean(row
                .courierSubmitFailedAt ||
                row.courierSubmitError?.trim()),
            courierSubmitError: row.courierSubmitError?.trim() || undefined,
            attachments: attachments.length > 0 ? attachments : undefined,
            stockDeducted: Boolean(row.stockDeductedAt),
            clientIp: row.clientIp?.trim() || undefined,
            assignedUserId: row.assignedUserId?.trim() ||
                undefined,
            orderCreditUserId: row.orderCreditUserId?.trim() || undefined,
            orderCreditAgentName: row.orderCreditAgentName?.trim() || undefined,
            orderCreditedAt: row.orderCreditedAt?.toISOString() || undefined,
            incentiveFlags: (() => {
                const raw = row.incentiveFlags;
                if (!raw)
                    return undefined;
                return {
                    crossSell: Boolean(raw.crossSell),
                    upsell: Boolean(raw.upsell),
                    originalAmount: typeof raw.originalAmount === 'number'
                        ? raw.originalAmount
                        : undefined,
                    currentAmount: typeof raw.currentAmount === 'number'
                        ? raw.currentAmount
                        : undefined,
                };
            })(),
            inboundOriginalSnapshot: (() => {
                const snap = row
                    .inboundOriginalSnapshot;
                if (!snap || typeof snap !== 'object')
                    return undefined;
                const s = snap;
                if (!Array.isArray(s.lines) || !Number.isFinite(s.amount ?? NaN)) {
                    return undefined;
                }
                return {
                    amount: Number(s.amount),
                    lines: s.lines.map((l) => ({
                        productId: l.productId ?? null,
                        variantId: l.variantId ?? null,
                        sku: l.sku ?? null,
                        quantity: Number(l.quantity ?? 0),
                        productName: l.productName || undefined,
                    })),
                };
            })(),
            incentiveEventCredits: (() => {
                const raw = row
                    .incentiveEventCredits;
                return Array.isArray(raw)
                    ? raw
                    : undefined;
            })(),
            employeeTouches: this.resolveEmployeeTouchesForRow({
                assignedUserId: row
                    .assignedUserId,
                assignedAgentName: row.assignedAgentName,
                logisticAssignedUserId: row.logisticAssignedUserId,
                logisticAssignedAgentName: row.logisticAssignedAgentName,
                orderCreditUserId: row.orderCreditUserId,
                orderCreditAgentName: row.orderCreditAgentName,
                incentiveEventCredits: row
                    .incentiveEventCredits,
                employeeTouches: row
                    .employeeTouches,
            }, teamByUserId, teamNameById),
            lineItems: row.lineItems.map((l) => ({
                id: l.id,
                productName: l.productName,
                sku: l.sku ?? undefined,
                quantity: l.quantity,
                returnedQuantity: l.returnedQuantity ?? 0,
                unitPrice: l.unitPrice,
                lineTotal: l.lineTotal,
                productId: l.productId ?? undefined,
                variantId: l.variantId ?? undefined,
                variationLabel: l.variationLabel ?? undefined,
                discount: l.discount ?? undefined,
                imageUrl: (l.productId && imageByProductId?.get(l.productId)) || undefined,
            })),
            timeline: (row.activities ?? [])
                .filter((a) => !isHiddenOrderTimelineActivity(a))
                .map((a) => ({
                id: a.id,
                type: this.mapTimelineType(a.type),
                label: a.label,
                description: a.description ?? undefined,
                timestamp: a.createdAt.toISOString(),
                actorName: a.actorName ?? undefined,
            })),
            timelineHasMore: false,
        };
    }
    async toDetailEnriched(organizationId, row) {
        const productIds = [
            ...new Set(row.lineItems
                .map((l) => l.productId)
                .filter((id) => Boolean(id))),
        ];
        const productImages = productIds.length > 0
            ? await this.prisma.product.findMany({
                where: { organizationId, id: { in: productIds } },
                select: { id: true, imageUrl: true },
            })
            : [];
        const imageByProductId = new Map(productImages.map((p) => [p.id, p.imageUrl ?? undefined]));
        const eventCredits = this.readIncentiveEventCredits(row.incentiveEventCredits);
        const storedTouches = Array.isArray(row.employeeTouches)
            ? row.employeeTouches
            : [];
        const [followup, followUpActivity, teamByUserId, teamNameById] = await Promise.all([
            this.prisma.followup.findFirst({
                where: { organizationId, orderId: row.id },
                select: { scheduleDate: true },
                orderBy: { scheduleDate: 'desc' },
            }),
            this.prisma.orderActivity.findFirst({
                where: {
                    organizationId,
                    orderId: row.id,
                    label: 'Follow-up scheduled',
                },
                orderBy: { createdAt: 'desc' },
                select: { createdAt: true },
            }),
            this.resolveUserTeamMap(organizationId, [
                row.assignedUserId,
                row
                    .logisticAssignedUserId,
                row.orderCreditUserId,
                ...(eventCredits ?? []).map((credit) => credit.userId),
                ...storedTouches.map((touch) => touch.userId),
            ]),
            this.resolveTeamNameById(organizationId, [
                ...(eventCredits ?? []).map((credit) => credit.teamId),
                ...storedTouches.map((touch) => touch.teamId),
            ]),
        ]);
        const [detail, timelinePage] = await Promise.all([
            Promise.resolve(this.toDetail(row, imageByProductId, teamByUserId, teamNameById)),
            this.listTimeline(organizationId, row.id, {
                limit: 5,
                orderId: row.id,
            }),
        ]);
        return {
            ...detail,
            timeline: timelinePage.items,
            timelineHasMore: timelinePage.hasMore,
            followUpDueAt: followup?.scheduleDate
                ? followup.scheduleDate.toISOString()
                : detail.followUpDueAt,
            followUpSetAt: followUpActivity?.createdAt
                ? followUpActivity.createdAt.toISOString()
                : detail.followUpSetAt,
        };
    }
    mapTimelineType(type) {
        if (type === 'created' ||
            type === 'confirmed' ||
            type === 'hold' ||
            type === 'cancelled' ||
            type === 'delivered' ||
            type === 'note' ||
            type === 'assigned') {
            return type;
        }
        return 'note';
    }
};
exports.OrdersService = OrdersService;
exports.OrdersService = OrdersService = OrdersService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__param(15, (0, common_1.Inject)((0, common_1.forwardRef)(() => require('./pathao-sync.service').PathaoSyncService))),
    tslib_1.__param(16, (0, common_1.Inject)((0, common_1.forwardRef)(() => require('./carrybee-sync.service').CarrybeeSyncService))),
    tslib_1.__param(19, (0, common_1.Optional)()),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        coupons_service_1.CouponsService,
        inventory_catalog_service_1.InventoryCatalogService,
        leads_service_1.LeadsService,
        customers_service_1.CustomersService,
        followups_service_1.FollowupsService,
        pathao_courier_service_1.PathaoCourierService,
        carrybee_courier_service_1.CarrybeeCourierService,
        courier_integrations_service_1.CourierIntegrationsService,
        courier_phone_history_service_1.CourierPhoneHistoryService,
        order_payments_service_1.OrderPaymentsService,
        org_order_statuses_service_1.OrgOrderStatusesService,
        sms_service_1.SmsService,
        automations_service_1.AutomationsService,
        security_blocks_service_1.SecurityBlocksService, Function, Function, order_realtime_service_1.OrderRealtimeService,
        order_activity_service_1.OrderActivityService,
        meta_capi_service_1.MetaCapiService])
], OrdersService);
/** Day bounds in the shopper-facing business zone, never the server's local TZ. */
function dailyWindowsFor(dateRange, dateFrom, dateTo, timeFrom, timeTo) {
    if (dateRange !== 'hourly' || !dateFrom || !dateTo || !timeFrom || !timeTo)
        return undefined;
    try {
        return (0, zoned_date_range_1.dailyClockWindows)(dateFrom, dateTo, timeFrom, timeTo);
    }
    catch (error) {
        throw new common_1.BadRequestException(error instanceof Error ? error.message : 'Choose a valid hourly range');
    }
}
function resolveCreatedAtFilter(dateRange, dateFrom, dateTo, timeZone, timeFrom, timeTo) {
    return (0, zoned_date_range_1.applyClockToRange)((0, zoned_date_range_1.resolveZonedDateFilter)({ dateRange, dateFrom, dateTo, timeZone }), { dateRange, timeFrom, timeTo, timeZone });
}
const AGENT_SUMMARY_DELIVERED = new Set([
    'delivered',
    'completed',
    'partial_delivered',
]);
const AGENT_SUMMARY_RETURNED = new Set(['returned', 'pending_return']);
const AGENT_SUMMARY_CANCELLED = new Set(['cancelled']);
function emptyAgentSummaryRow(agentName) {
    return {
        agentName,
        orders: 0,
        amount: 0,
        deliveryCharge: 0,
        byStatus: {},
        upsellCount: 0,
        crossSellCount: 0,
        addedValue: 0,
        delivered: 0,
        returned: 0,
        cancelled: 0,
    };
}
function addAgentSummaryOrders(row, status, count, amount, deliveryCharge) {
    row.orders += count;
    row.amount += amount;
    row.deliveryCharge += deliveryCharge;
    const cell = row.byStatus[status] ?? {
        count: 0,
        amount: 0,
        deliveryCharge: 0,
    };
    cell.count += count;
    cell.amount += amount;
    cell.deliveryCharge += deliveryCharge;
    row.byStatus[status] = cell;
    if (AGENT_SUMMARY_DELIVERED.has(status))
        row.delivered += count;
    if (AGENT_SUMMARY_RETURNED.has(status))
        row.returned += count;
    if (AGENT_SUMMARY_CANCELLED.has(status))
        row.cancelled += count;
}
function mergeAgentSummaryRow(into, from) {
    into.orders += from.orders;
    into.amount += from.amount;
    into.deliveryCharge += from.deliveryCharge;
    into.upsellCount += from.upsellCount;
    into.crossSellCount += from.crossSellCount;
    into.addedValue += from.addedValue;
    into.delivered += from.delivered;
    into.returned += from.returned;
    into.cancelled += from.cancelled;
    for (const [status, cell] of Object.entries(from.byStatus)) {
        const target = into.byStatus[status] ?? {
            count: 0,
            amount: 0,
            deliveryCharge: 0,
        };
        target.count += cell.count;
        target.amount += cell.amount;
        target.deliveryCharge += cell.deliveryCharge;
        into.byStatus[status] = target;
    }
}
const UTM_FILTER_COLUMNS = {
    utm_id: 'utmId',
    utmid: 'utmId',
    utm_campaign: 'utmCampaign',
    utmcampaign: 'utmCampaign',
    utm_source: 'utmSource',
    utmsource: 'utmSource',
    utm_medium: 'utmMedium',
    utmmedium: 'utmMedium',
    utm_content: 'utmContent',
    utmcontent: 'utmContent',
};
/** Auto website-ingest / customer-submit noise that should not appear in Activity. */
function isSystemIngestNoteActivity(type, label, description) {
    const text = description ?? '';
    // Auto Incomplete → Pending (customer submitted) — hide; manual status changes stay.
    if (label?.startsWith('Status changed to ') &&
        text.includes('customer submitted')) {
        return true;
    }
    if (type !== 'note')
        return false;
    if (label && label !== 'Note updated')
        return false;
    if (!text.trim())
        return false;
    return (text.includes('Ingested from ') ||
        text.includes('Client IP:') ||
        text.includes('Linked website submit') ||
        text.includes('Website status ') ||
        text.includes('Unmatched SKU(s):') ||
        /\bext #\S+/.test(text));
}
/**
 * Activity shows staff work + Order created only.
 * Website/customer sync edits are hidden (even legacy "Order updated" rows).
 */
function isHiddenOrderTimelineActivity(a) {
    if (a.label === 'Order created')
        return false;
    if (isSystemIngestNoteActivity(a.type, a.label, a.description))
        return true;
    const actor = a.actorName?.trim() ?? '';
    if (/^Website\s*·/i.test(actor))
        return true;
    if (actor === 'System' || actor === 'Customer')
        return true;
    // Field edits without a logged-in member (website ingest / automation).
    if (!a.actorUserId &&
        (a.label === 'Order updated' ||
            a.label === 'Products updated' ||
            a.label?.startsWith('Edited by'))) {
        return true;
    }
    return false;
}
/** Strip system ingest lines from the Notes field for display/editing. */
function stripSystemIngestNoteLines(notes) {
    if (!notes?.trim())
        return notes ?? undefined;
    const cleaned = notes
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !isSystemIngestNoteActivity('note', 'Note updated', line))
        .join('\n')
        .trim();
    return cleaned || undefined;
}
/** Whitelisted order UTM column. Unknown properties are ignored. */
function utmFilterColumn(property) {
    const key = property?.trim().toLowerCase().replace(/[\s-]+/g, '_') ?? '';
    return UTM_FILTER_COLUMNS[key];
}
function parseIdList(raw, max = 50) {
    if (!raw?.trim())
        return [];
    return [
        ...new Set(raw
            .split(',')
            .map((id) => id.trim())
            .filter((id) => id && id.length <= 64)),
    ].slice(0, max);
}
function resolveOrderListSort(sortBy, sortDir, opts) {
    const dir = sortDir === 'asc' ? 'asc' : 'desc';
    const incompleteQueue = Boolean(opts?.incompleteQueue);
    const allowed = new Set([
        'createdAt',
        'updatedAt',
        'amount',
        'orderNumber',
        'customerName',
        'status',
        'paymentStatus',
    ]);
    // UI Date column id is `date` — Incomplete sorts by last activity, others by created.
    let key = sortBy?.trim();
    if (key === 'date') {
        key = incompleteQueue ? 'updatedAt' : 'createdAt';
    }
    if (key && allowed.has(key)) {
        return { [key]: dir };
    }
    return incompleteQueue ? { updatedAt: 'desc' } : { createdAt: 'desc' };
}
