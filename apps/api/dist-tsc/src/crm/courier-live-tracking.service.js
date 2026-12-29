"use strict";
var CourierLiveTrackingService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourierLiveTrackingService = void 0;
exports.pathaoTrackingUrl = pathaoTrackingUrl;
exports.carrybeeTrackingUrl = carrybeeTrackingUrl;
exports.toLocalBdPhone = toLocalBdPhone;
exports.mapPathaoTracking = mapPathaoTracking;
exports.mapCarrybeeTracking = mapCarrybeeTracking;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const carrybee_courier_service_1 = require("./carrybee-courier.service");
const PATHAO_TRACKING_API = 'https://merchant.pathao.com/api/v1/user/tracking';
const CARRYBEE_TRACKING_API = 'https://api-merchant.carrybee.com/api/v2/track-order';
const TIMEOUT_MS = 10_000;
function pathaoTrackingUrl(consignmentId, phone) {
    const qs = new URLSearchParams({ consignment_id: consignmentId, phone });
    return `https://merchant.pathao.com/tracking?${qs.toString()}`;
}
function carrybeeTrackingUrl(consignmentId) {
    return `https://merchant.carrybee.com/order-track/${encodeURIComponent(consignmentId)}`;
}
/** Pathao public tracking wants the 11-digit local number (01XXXXXXXXX). */
function toLocalBdPhone(raw) {
    const digits = raw.replace(/\D/g, '');
    if (digits.startsWith('880'))
        return `0${digits.slice(3)}`;
    if (digits.length === 10 && digits.startsWith('1'))
        return `0${digits}`;
    return digits;
}
function num(value) {
    if (value === null || value === undefined || value === '')
        return undefined;
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
}
function str(value) {
    if (value === null || value === undefined)
        return undefined;
    const s = String(value).trim();
    return s ? s : undefined;
}
function obj(value) {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? value
        : {};
}
function arr(value) {
    return Array.isArray(value) ? value.map(obj) : [];
}
const PATHAO_STEPS = [
    'Accepted',
    'Picked',
    'In-Transit',
    'Ready for Delivery',
    'Delivered',
];
function mapPathaoTracking(data, consignmentId, phone) {
    const order = obj(data['order']);
    const state = obj(data['state']);
    const log = arr(data['log']);
    const currentStatus = str(state['name']) ?? str(order['transfer_status']) ?? 'Unknown';
    const reachedGroups = new Map();
    for (const entry of log) {
        const group = Array.isArray(entry['grouped_status'])
            ? str(entry['grouped_status'][0])
            : undefined;
        if (group && !reachedGroups.has(group.toLowerCase())) {
            reachedGroups.set(group.toLowerCase(), str(entry['created_at']));
        }
    }
    const currentIdx = PATHAO_STEPS.findIndex((s) => s.toLowerCase() === currentStatus.toLowerCase());
    const steps = PATHAO_STEPS.map((label, i) => ({
        label: label.replace('-', ' '),
        done: reachedGroups.has(label.toLowerCase()) ||
            (currentIdx >= 0 && i <= currentIdx),
        at: reachedGroups.get(label.toLowerCase()),
    }));
    return {
        provider: 'pathao',
        consignmentId: str(order['consignment']) ?? consignmentId,
        trackingUrl: pathaoTrackingUrl(consignmentId, phone),
        currentStatus,
        estimatedDate: str(order['estimated_date']),
        receiver: {
            name: str(order['recipient_name']),
            phone: str(order['recipient_phone']),
            address: str(order['recipient_address']),
        },
        collectableAmount: num(order['collectable_amount']),
        collectedAmount: num(order['collected_amount']),
        parcel: {
            description: str(order['order_description']),
            bookedAt: str(order['created_at']),
        },
        steps,
        events: log.map((entry) => ({
            at: str(entry['created_at']) ?? '',
            description: str(entry['desc']) ?? '',
            note: str(entry['notes']),
        })),
    };
}
function mapCarrybeeTracking(data, consignmentId, details) {
    const order = obj(data['order']);
    const agent = obj(data['agent']);
    const total = num(order['total_fee']);
    const cod = num(order['cod_fee']);
    const agentName = str(agent['name']);
    return {
        provider: 'carrybee',
        consignmentId: str(order['consignment_id']) ?? consignmentId,
        trackingUrl: carrybeeTrackingUrl(consignmentId),
        currentStatus: str(order['current_status']) ?? 'Unknown',
        estimatedDate: str(order['estimated_date']),
        receiver: {
            name: str(order['receiver_name']),
            address: str(order['receiver_address']),
        },
        collectableAmount: num(order['collectable_amount']),
        collectedAmount: details?.collectedAmount,
        // `delivery_fee` comes back in an inconsistent unit; derive from total − COD.
        charges: total !== undefined
            ? { total, cod: cod ?? 0, delivery: Math.max(0, total - (cod ?? 0)) }
            : undefined,
        attempt: details?.attempt,
        parcel: {
            quantity: num(order['quantity']),
            weightGrams: num(order['weight']),
            description: str(order['product_description']),
            bookedAt: str(order['created_at']),
        },
        deliveryAgent: agentName
            ? { name: agentName, phone: str(agent['phone']) }
            : undefined,
        steps: arr(data['states']).map((s) => ({
            label: str(s['plain_text']) ?? str(s['slug']) ?? '',
            done: Number(s['status']) === 1,
            at: str(s['happened_at']),
        })),
        events: arr(data['logs']).map((entry) => ({
            at: str(entry['date_time_tz']) ?? str(entry['date_time']) ?? '',
            description: str(entry['title']) ?? '',
        })),
    };
}
let CourierLiveTrackingService = CourierLiveTrackingService_1 = class CourierLiveTrackingService {
    constructor(prisma, carrybee) {
        this.prisma = prisma;
        this.carrybee = carrybee;
        this.logger = new common_1.Logger(CourierLiveTrackingService_1.name);
    }
    async getLiveTracking(organizationId, idOrNumber) {
        const order = await this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
            },
            select: {
                customerPhone: true,
                courierProvider: true,
                courierConsignmentId: true,
                courierTrackingCode: true,
            },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        const consignmentId = (order.courierConsignmentId ??
            order.courierTrackingCode ??
            '').trim();
        const provider = (order.courierProvider ?? '').toLowerCase();
        if (!consignmentId || (provider !== 'pathao' && provider !== 'carrybee')) {
            throw new common_1.BadRequestException('This order is not booked with Pathao or Carrybee');
        }
        if (provider === 'pathao') {
            const phone = toLocalBdPhone(order.customerPhone);
            const data = await this.fetchJson(PATHAO_TRACKING_API, {
                method: 'POST',
                body: JSON.stringify({
                    consignment_id: consignmentId,
                    phone_no: phone,
                }),
            }, 'Pathao');
            return mapPathaoTracking(obj(data['data']), consignmentId, phone);
        }
        const [data, details] = await Promise.all([
            this.fetchJson(`${CARRYBEE_TRACKING_API}?consignment_id=${encodeURIComponent(consignmentId)}`, { method: 'GET' }, 'Carrybee'),
            this.carrybee
                .getOrderDetails(organizationId, consignmentId)
                .then((d) => ({
                collectedAmount: num(d.collectedAmount),
                attempt: d.attempt,
            }))
                .catch((err) => {
                this.logger.warn(`Carrybee details for ${consignmentId} unavailable: ${err instanceof Error ? err.message : err}`);
                return undefined;
            }),
        ]);
        return mapCarrybeeTracking(obj(data['data']), consignmentId, details);
    }
    async fetchJson(url, init, label) {
        let res;
        try {
            res = await fetch(url, {
                ...init,
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
        }
        catch (err) {
            const detail = err instanceof Error ? err.message : 'network error';
            throw new common_1.BadGatewayException(`${label} tracking unreachable: ${detail}`);
        }
        const json = obj(await res.json().catch(() => ({})));
        if (!res.ok || json['error'] === true || json['type'] === 'error') {
            const message = str(json['message']);
            throw new common_1.BadGatewayException(`${label} tracking not available${message ? `: ${message}` : ` (HTTP ${res.status})`}`);
        }
        return json;
    }
};
exports.CourierLiveTrackingService = CourierLiveTrackingService;
exports.CourierLiveTrackingService = CourierLiveTrackingService = CourierLiveTrackingService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        carrybee_courier_service_1.CarrybeeCourierService])
], CourierLiveTrackingService);
