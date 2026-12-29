"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCustomerListQuery = parseCustomerListQuery;
exports.splitCsv = splitCsv;
function num(value) {
    if (value === undefined || value === '')
        return undefined;
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
}
function bool(value) {
    if (value === undefined || value === '')
        return undefined;
    return value === 'true' || value === '1';
}
function parseCustomerListQuery(raw) {
    const followupStatus = raw.followupStatus === 'pending' ||
        raw.followupStatus === 'none' ||
        raw.followupStatus === 'overdue'
        ? raw.followupStatus
        : undefined;
    return {
        segment: raw.segment,
        status: raw.status,
        search: raw.search,
        district: raw.district,
        employee: raw.employee,
        product: raw.product,
        productExclude: bool(raw.productExclude),
        createdFrom: raw.createdFrom,
        createdTo: raw.createdTo,
        orderDateFrom: raw.orderDateFrom,
        orderDateTo: raw.orderDateTo,
        lastOrderFrom: raw.lastOrderFrom,
        lastOrderTo: raw.lastOrderTo,
        noOrderFrom: raw.noOrderFrom,
        noOrderTo: raw.noOrderTo,
        followupFrom: raw.followupFrom,
        followupTo: raw.followupTo,
        followupStatus,
        deliveredFrom: raw.deliveredFrom,
        deliveredTo: raw.deliveredTo,
        orderCount: num(raw.orderCount),
        orderCountOp: raw.orderCountOp,
        deliveredCount: num(raw.deliveredCount),
        deliveredCountOp: raw.deliveredCountOp,
        orderStatuses: raw.orderStatuses,
        orderStatusesExclude: bool(raw.orderStatusesExclude),
        orderSources: raw.orderSources,
        orderSourcesExclude: bool(raw.orderSourcesExclude),
        customerTag: raw.customerTag,
        amountMin: num(raw.amountMin),
        amountMax: num(raw.amountMax),
        courierScoreMin: num(raw.courierScoreMin),
        page: Number(raw.page) || 1,
        pageSize: Number(raw.pageSize) || 20,
    };
}
function splitCsv(value) {
    if (!value?.trim())
        return [];
    return value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
}
