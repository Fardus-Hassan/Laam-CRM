"use strict";
var BizmationImportService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.BizmationImportService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const pagination_1 = require("../common/pagination");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
const orders_service_1 = require("./orders.service");
const phone_util_1 = require("./phone.util");
const BIZ_BASE = 'https://api.bizmation.io/api/public/v1';
/** Stay under Bizmation's 120/min limit. */
const RATE_PER_MINUTE = 110;
const MIN_REQUEST_GAP_MS = Math.ceil(60_000 / RATE_PER_MINUTE);
/** How many order_ids to process per pump tick (each call still paced). */
const SLICE_SIZE = 10;
/** Cap missing-id samples stored on the job (count stays exact). */
const MISSING_IDS_SAMPLE_MAX = 500;
function asRecord(value) {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? value
        : {};
}
function readPath(root, path) {
    if (!path.trim())
        return undefined;
    let cur = root;
    for (const part of path.split('.')) {
        if (!cur || typeof cur !== 'object')
            return undefined;
        cur = cur[part];
    }
    return cur;
}
function asString(value) {
    if (value == null)
        return '';
    return String(value).trim();
}
function asNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
}
function maskToken(value) {
    if (!value)
        return null;
    if (value.length <= 4)
        return '****';
    return `****${value.slice(-4)}`;
}
function parseBizDate(raw) {
    if (!raw)
        return null;
    const iso = raw.includes('T') ? raw : raw.replace(' ', 'T') + '+06:00';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
}
let BizmationImportService = BizmationImportService_1 = class BizmationImportService {
    constructor(prisma, orders) {
        this.prisma = prisma;
        this.orders = orders;
        this.logger = new common_1.Logger(BizmationImportService_1.name);
        this.timer = null;
        this.pumping = false;
        this.lastBizRequestAt = 0;
    }
    onModuleInit() {
        this.timer = setInterval(() => {
            void this.pumpJobs();
        }, MIN_REQUEST_GAP_MS);
        this.timer.unref?.();
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    async getConfig(organizationId) {
        const row = await this.ensureConfig(organizationId);
        const creds = this.readCreds(row.credentialsEnc);
        return {
            mode: row.mode,
            fieldMap: this.mergeFieldMap(row.fieldMap),
            statusMap: this.mergeStatusMap(row.statusMap),
            productMap: this.mergeProductMap(row.productMap),
            hasCredentials: Boolean(creds),
            accessTokenMasked: maskToken(creds?.accessToken),
            apiTokenMasked: maskToken(creds?.apiToken),
        };
    }
    async saveConfig(organizationId, input) {
        const row = await this.ensureConfig(organizationId);
        const current = this.readCreds(row.credentialsEnc);
        let credentialsEnc = row.credentialsEnc;
        if (input.accessToken?.trim() || input.apiToken?.trim()) {
            const next = {
                accessToken: input.accessToken?.trim() || current?.accessToken || '',
                apiToken: input.apiToken?.trim() || current?.apiToken || '',
            };
            if (!next.accessToken || !next.apiToken) {
                throw new common_1.BadRequestException('Both Bizmation tokens are required');
            }
            credentialsEnc = (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(next));
        }
        await this.prisma.bizmationImportConfig.update({
            where: { id: row.id },
            data: {
                mode: input.mode ?? row.mode,
                fieldMap: {
                    ...this.mergeFieldMap(row.fieldMap),
                    ...(input.fieldMap ?? {}),
                },
                statusMap: {
                    ...this.mergeStatusMap(row.statusMap),
                    ...(input.statusMap ?? {}),
                },
                ...(input.productMap !== undefined
                    ? { productMap: this.mergeProductMap(input.productMap) }
                    : {}),
                credentialsEnc,
            },
        });
        return this.getConfig(organizationId);
    }
    /**
     * Unique Bizmation products/variants seen in staged (or sample-fetched) orders,
     * with current map + auto-suggested Laam catalog matches.
     */
    async discoverProducts(organizationId, jobId) {
        const config = await this.ensureConfig(organizationId);
        const productMap = this.mergeProductMap(config.productMap);
        const stagedWhere = {
            organizationId,
            ...(jobId
                ? { jobId }
                : { status: { in: ['staged', 'failed'] } }),
        };
        const staged = await this.prisma.bizmationStagedOrder.findMany({
            where: stagedWhere,
            select: { payload: true },
            take: 5000,
            orderBy: { createdAt: 'desc' },
        });
        const byKey = new Map();
        for (const row of staged) {
            const order = asRecord(row.payload);
            const items = Array.isArray(order.items) ? order.items : [];
            for (const raw of items) {
                const item = asRecord(raw);
                const title = asString(item.title) || 'Item';
                const variation = asString(item.variation);
                const sku = asString(item.sku);
                const bizProductId = item.product_id == null ? null : Number(item.product_id);
                const bizVariationId = item.variation_id == null ? null : Number(item.variation_id);
                const key = (0, types_1.bizmationProductKey)(bizProductId, bizVariationId);
                const nameKey = (0, types_1.bizmationProductNameKey)(title, variation);
                const existing = byKey.get(key);
                if (existing) {
                    existing.seenCount += 1;
                    continue;
                }
                byKey.set(key, {
                    key,
                    nameKey,
                    bizProductId: Number.isFinite(bizProductId) ? bizProductId : null,
                    bizVariationId: Number.isFinite(bizVariationId) ? bizVariationId : null,
                    title,
                    variation,
                    sku,
                    seenCount: 1,
                    mapped: productMap[key] ?? productMap[nameKey] ?? null,
                    suggested: null,
                });
            }
        }
        // Sellable / main catalog only — exclude RM/PM material categories.
        const materialCats = await this.prisma.orgCategory.findMany({
            where: { organizationId, kind: 'product', deletedAt: null },
            select: { id: true, slug: true, label: true },
        });
        const materialIds = materialCats
            .filter((c) => (0, types_1.isMaterialCategorySlug)(c.slug, c.label))
            .map((c) => c.id);
        const catalog = await this.prisma.product.findMany({
            where: {
                organizationId,
                deletedAt: null,
                status: 'active',
                ...(materialIds.length
                    ? {
                        OR: [{ categoryId: null }, { categoryId: { notIn: materialIds } }],
                    }
                    : {}),
            },
            select: {
                id: true,
                name: true,
                sku: true,
                variants: {
                    select: { id: true, label: true, sku: true },
                },
            },
            orderBy: { name: 'asc' },
            take: 2000,
        });
        const items = [...byKey.values()].map((row) => {
            if (!row.mapped) {
                row.suggested = this.suggestCatalogMatch(row, catalog);
            }
            return row;
        });
        items.sort((a, b) => b.seenCount - a.seenCount || a.title.localeCompare(b.title));
        return {
            total: items.length,
            mappedCount: items.filter((i) => i.mapped).length,
            items,
            catalog: catalog.map((p) => ({
                id: p.id,
                name: p.name,
                sku: p.sku,
                variants: p.variants.map((v) => ({
                    id: v.id,
                    label: v.label,
                    sku: v.sku,
                })),
            })),
        };
    }
    async startJob(organizationId, input) {
        const fromId = Math.floor(input.fromId);
        const toId = Math.floor(input.toId);
        if (!Number.isFinite(fromId) || !Number.isFinite(toId) || fromId < 1 || toId < fromId) {
            throw new common_1.BadRequestException('Give a valid order_id range, e.g. 1–100000');
        }
        const config = await this.ensureConfig(organizationId);
        if (!this.readCreds(config.credentialsEnc)) {
            throw new common_1.BadRequestException('Save Bizmation tokens first');
        }
        const busy = await this.prisma.bizmationImportJob.findFirst({
            where: {
                organizationId,
                status: { in: ['queued', 'running'] },
            },
        });
        if (busy) {
            throw new common_1.BadRequestException('A range job is already running');
        }
        const mode = input.mode ?? config.mode;
        const job = await this.prisma.bizmationImportJob.create({
            data: {
                organizationId,
                fromId,
                toId,
                mode,
                status: 'queued',
                nextId: fromId,
            },
        });
        void this.pumpJobs();
        return this.mapJob(job);
    }
    async listJobs(organizationId) {
        const rows = await this.prisma.bizmationImportJob.findMany({
            where: { organizationId },
            orderBy: { createdAt: 'desc' },
            take: 20,
        });
        return rows.map((row) => this.mapJob(row));
    }
    async getJob(organizationId, jobId) {
        const job = await this.prisma.bizmationImportJob.findFirst({
            where: { id: jobId, organizationId },
        });
        if (!job)
            throw new common_1.BadRequestException('Job not found');
        return this.mapJob(job);
    }
    async stopJob(organizationId, jobId) {
        const job = await this.prisma.bizmationImportJob.findFirst({
            where: { id: jobId, organizationId },
        });
        if (!job)
            throw new common_1.BadRequestException('Job not found');
        if (job.status !== 'queued' && job.status !== 'running') {
            throw new common_1.BadRequestException('This pull is not running');
        }
        const updated = await this.prisma.bizmationImportJob.update({
            where: { id: job.id },
            data: { status: 'paused' },
        });
        return this.mapJob(updated);
    }
    async listStaged(organizationId, jobId, page = 1, pageSize = 50, status, inbox) {
        const job = await this.prisma.bizmationImportJob.findFirst({
            where: { id: jobId, organizationId },
            select: { id: true },
        });
        if (!job)
            throw new common_1.BadRequestException('Job not found');
        return this.listReview(organizationId, page, pageSize, status, inbox);
    }
    /**
     * Review is org-wide. A later pull must not hide leftovers from an earlier job.
     * Auto leftovers keep Missing, Skipped, Failed, and orders that still need mapping.
     */
    async listReview(organizationId, page = 1, pageSize = 50, status, inbox) {
        const take = (0, pagination_1.clampPageSize)(pageSize, 50);
        const safePage = Math.max(1, page);
        const skip = (safePage - 1) * take;
        const filter = (status ?? 'all').trim() || 'all';
        const leftovers = (inbox ?? 'all').trim() === 'leftovers';
        const inboxWhere = this.reviewStagedWhere(organizationId, 'all', leftovers);
        const unfilteredTotal = await this.prisma.bizmationStagedOrder.count({
            where: inboxWhere,
        });
        if (filter === 'missing') {
            const missingIds = await this.listMissingBizOrderIds(organizationId);
            const slice = missingIds.slice(skip, skip + take);
            return {
                total: missingIds.length,
                unfilteredTotal,
                page: safePage,
                pageSize: take,
                items: slice.map((bizOrderId) => ({
                    id: `missing-${bizOrderId}`,
                    bizOrderId,
                    status: 'missing',
                    preview: null,
                    error: 'Order not found in Bizmation',
                    crmOrderId: null,
                    crmOrderNumber: null,
                    crmOrderDeleted: false,
                    skipReason: null,
                })),
            };
        }
        const where = this.reviewStagedWhere(organizationId, filter, leftovers);
        const [total, rows] = await Promise.all([
            this.prisma.bizmationStagedOrder.count({ where }),
            this.prisma.bizmationStagedOrder.findMany({
                where,
                orderBy: { bizOrderId: 'asc' },
                skip,
                take,
            }),
        ]);
        return {
            total,
            unfilteredTotal,
            page: safePage,
            pageSize: take,
            items: await this.withMatchedCrmOrders(organizationId, rows),
        };
    }
    async clearReview(organizationId) {
        const running = await this.prisma.bizmationImportJob.findFirst({
            where: { organizationId, status: { in: ['queued', 'running'] } },
            select: { id: true },
        });
        if (running) {
            throw new common_1.BadRequestException('Stop the running pull before clearing Review');
        }
        await this.ensureConfig(organizationId);
        const deleted = await this.prisma.bizmationStagedOrder.deleteMany({
            where: { organizationId },
        });
        await this.prisma.bizmationImportConfig.update({
            where: { organizationId },
            data: { reviewClearedAt: new Date() },
        });
        this.logger.log(`Cleared Bizmation Review for org ${organizationId}: ${deleted.count} staged rows`);
        return { deleted: deleted.count };
    }
    reviewStagedWhere(organizationId, filter, leftovers) {
        if (filter === 'unmapped') {
            return {
                organizationId,
                status: 'staged',
                error: { startsWith: 'Needs mapping' },
            };
        }
        if (filter === 'staged' ||
            filter === 'imported' ||
            filter === 'skipped' ||
            filter === 'failed') {
            return { organizationId, status: filter };
        }
        if (!leftovers)
            return { organizationId };
        return {
            organizationId,
            OR: [
                { status: 'skipped' },
                { status: 'failed' },
                { status: 'staged', error: { startsWith: 'Needs mapping' } },
            ],
        };
    }
    /**
     * Skipped rows already store the matched CRM order. Resolve the live order
     * number so Review can say which Laam order caused the skip, including one
     * that now sits in the recycle bin.
     */
    async withMatchedCrmOrders(organizationId, rows) {
        const crmIds = [
            ...new Set(rows
                .filter((row) => row.status === 'skipped' || row.status === 'imported')
                .map((row) => row.crmOrderId)
                .filter((id) => Boolean(id))),
        ];
        const skippedBizIds = rows
            .filter((row) => row.status === 'skipped')
            .map((row) => row.bizOrderId);
        const orderSelect = {
            id: true,
            orderNumber: true,
            deletedAt: true,
            externalOrderId: true,
            websiteStoreId: true,
        };
        const [byId, byBiz] = await Promise.all([
            crmIds.length
                ? this.prisma.order.findMany({
                    where: { organizationId, id: { in: crmIds } },
                    select: orderSelect,
                })
                : Promise.resolve([]),
            skippedBizIds.length
                ? this.prisma.order.findMany({
                    where: {
                        organizationId,
                        OR: [
                            {
                                websiteStoreId: null,
                                externalOrderId: { in: skippedBizIds.map(String) },
                            },
                            {
                                orderNumber: {
                                    in: skippedBizIds.map((id) => `BZ-${id}`),
                                },
                            },
                        ],
                    },
                    select: orderSelect,
                })
                : Promise.resolve([]),
        ]);
        const orderById = new Map(byId.map((order) => [order.id, order]));
        const orderByBiz = new Map();
        for (const order of byBiz) {
            if (order.websiteStoreId == null && order.externalOrderId) {
                if (!orderByBiz.has(order.externalOrderId)) {
                    orderByBiz.set(order.externalOrderId, order);
                }
            }
            if (order.orderNumber.startsWith('BZ-')) {
                const bizId = order.orderNumber.slice(3);
                if (!orderByBiz.has(bizId))
                    orderByBiz.set(bizId, order);
            }
        }
        return rows.map((row) => {
            const matched = (row.crmOrderId ? orderById.get(row.crmOrderId) : undefined) ??
                (row.status === 'skipped'
                    ? orderByBiz.get(String(row.bizOrderId))
                    : undefined);
            const deleted = Boolean(matched?.deletedAt);
            return {
                id: row.id,
                bizOrderId: row.bizOrderId,
                status: row.status,
                preview: row.preview,
                error: row.error,
                crmOrderId: matched?.id ?? row.crmOrderId,
                crmOrderNumber: matched?.orderNumber ?? null,
                crmOrderDeleted: deleted,
                skipReason: row.status !== 'skipped'
                    ? null
                    : !matched
                        ? 'already_in_laam_unresolved'
                        : deleted
                            ? 'already_in_recycle_bin'
                            : 'already_in_laam',
            };
        });
    }
    async listMissingBizOrderIds(organizationId) {
        const config = await this.ensureConfig(organizationId);
        const jobs = await this.prisma.bizmationImportJob.findMany({
            where: {
                organizationId,
                ...(config.reviewClearedAt
                    ? { createdAt: { gt: config.reviewClearedAt } }
                    : {}),
            },
            select: { fromId: true, toId: true, nextId: true },
        });
        const rows = await this.prisma.bizmationStagedOrder.findMany({
            where: { organizationId },
            select: { bizOrderId: true },
        });
        const found = new Set(rows.map((row) => row.bizOrderId));
        const missing = new Set();
        for (const job of jobs) {
            const processedEnd = Math.min(job.toId, job.nextId - 1);
            if (processedEnd < job.fromId)
                continue;
            for (let id = job.fromId; id <= processedEnd; id += 1) {
                if (!found.has(id))
                    missing.add(id);
            }
        }
        return [...missing].sort((a, b) => a - b);
    }
    async mergeSelected(organizationId, stagedIds) {
        const ids = [...new Set(stagedIds.map((id) => id.trim()).filter(Boolean))];
        if (!ids.length)
            throw new common_1.BadRequestException('Select at least one staged order');
        if (ids.length > 200) {
            throw new common_1.BadRequestException('Merge at most 200 orders at a time');
        }
        const config = await this.ensureConfig(organizationId);
        const fieldMap = this.mergeFieldMap(config.fieldMap);
        const statusMap = this.mergeStatusMap(config.statusMap);
        const productMap = this.mergeProductMap(config.productMap);
        let imported = 0;
        let updated = 0;
        let skipped = 0;
        let failed = 0;
        for (const id of ids) {
            const row = await this.prisma.bizmationStagedOrder.findFirst({
                where: { id, organizationId },
            });
            if (!row) {
                skipped += 1;
                continue;
            }
            try {
                const result = await this.applyOrder(organizationId, row.payload, fieldMap, statusMap, productMap);
                await this.prisma.bizmationStagedOrder.update({
                    where: { id: row.id },
                    data: {
                        status: result.skipped ? 'skipped' : 'imported',
                        crmOrderId: result.orderId,
                        crmCustomerId: result.customerId,
                        error: null,
                        preview: result.preview,
                    },
                });
                if (result.skipped)
                    skipped += 1;
                else if (result.updated)
                    updated += 1;
                else
                    imported += 1;
            }
            catch (err) {
                failed += 1;
                await this.prisma.bizmationStagedOrder.update({
                    where: { id: row.id },
                    data: {
                        status: 'failed',
                        error: err instanceof Error ? err.message : String(err),
                    },
                });
            }
        }
        return { imported, updated, skipped, failed };
    }
    async pumpJobs() {
        if (this.pumping)
            return;
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return;
        this.pumping = true;
        try {
            const job = await this.prisma.bizmationImportJob.findFirst({
                where: { status: { in: ['queued', 'running'] } },
                orderBy: { createdAt: 'asc' },
            });
            if (!job)
                return;
            await this.runJobSlice(job.id);
        }
        catch (err) {
            this.logger.error(`Bizmation import pump failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        finally {
            this.pumping = false;
        }
    }
    async runJobSlice(jobId) {
        const job = await this.prisma.bizmationImportJob.findUnique({
            where: { id: jobId },
        });
        if (!job || (job.status !== 'queued' && job.status !== 'running'))
            return;
        const config = await this.ensureConfig(job.organizationId);
        const creds = this.readCreds(config.credentialsEnc);
        if (!creds) {
            await this.prisma.bizmationImportJob.update({
                where: { id: job.id },
                data: { status: 'failed', lastError: 'Missing Bizmation tokens', finishedAt: new Date() },
            });
            return;
        }
        const marked = await this.prisma.bizmationImportJob.updateMany({
            where: { id: job.id, status: { in: ['queued', 'running'] } },
            data: { status: 'running' },
        });
        if (!marked.count)
            return;
        const fieldMap = this.mergeFieldMap(config.fieldMap);
        const statusMap = this.mergeStatusMap(config.statusMap);
        const productMap = this.mergeProductMap(config.productMap);
        let nextId = job.nextId;
        let fetched = job.fetchedCount;
        let missing = job.missingCount;
        let failed = job.failedCount;
        let imported = job.importedCount;
        let skipped = job.skippedCount;
        const missingIds = Array.isArray(job.missingIds)
            ? [...job.missingIds]
            : [];
        const sliceEnd = Math.min(job.toId, nextId + SLICE_SIZE - 1);
        let stopped = false;
        while (nextId <= sliceEnd) {
            const latest = await this.prisma.bizmationImportJob.findUnique({
                where: { id: job.id },
                select: { status: true },
            });
            if (!latest || (latest.status !== 'queued' && latest.status !== 'running')) {
                stopped = true;
                break;
            }
            try {
                const order = await this.fetchOrder(creds, nextId);
                if (!order) {
                    missing += 1;
                    if (missingIds.length < MISSING_IDS_SAMPLE_MAX) {
                        missingIds.push(nextId);
                    }
                }
                else {
                    fetched += 1;
                    const preview = this.buildPreview(order, fieldMap, statusMap);
                    const staged = await this.prisma.bizmationStagedOrder.upsert({
                        where: {
                            organizationId_bizOrderId: {
                                organizationId: job.organizationId,
                                bizOrderId: nextId,
                            },
                        },
                        create: {
                            organizationId: job.organizationId,
                            jobId: job.id,
                            bizOrderId: nextId,
                            payload: order,
                            preview: preview,
                            status: 'staged',
                        },
                        update: {
                            jobId: job.id,
                            payload: order,
                            preview: preview,
                            status: 'staged',
                            error: null,
                        },
                    });
                    if (job.mode === 'auto') {
                        try {
                            const unmapped = await this.findUnmappedLines(job.organizationId, order, productMap);
                            if (unmapped.length) {
                                await this.prisma.bizmationStagedOrder.update({
                                    where: { id: staged.id },
                                    data: {
                                        status: 'staged',
                                        error: `Needs mapping: ${unmapped.join('; ')}`,
                                    },
                                });
                            }
                            else {
                                const result = await this.applyOrder(job.organizationId, order, fieldMap, statusMap, productMap);
                                await this.prisma.bizmationStagedOrder.update({
                                    where: { id: staged.id },
                                    data: {
                                        status: result.skipped ? 'skipped' : 'imported',
                                        crmOrderId: result.orderId,
                                        crmCustomerId: result.customerId,
                                        error: null,
                                    },
                                });
                                if (result.skipped)
                                    skipped += 1;
                                else
                                    imported += 1;
                            }
                        }
                        catch (err) {
                            failed += 1;
                            await this.prisma.bizmationStagedOrder.update({
                                where: { id: staged.id },
                                data: {
                                    status: 'failed',
                                    error: err instanceof Error ? err.message : String(err),
                                },
                            });
                        }
                    }
                }
            }
            catch (err) {
                failed += 1;
                const message = err instanceof Error ? err.message : String(err);
                this.logger.warn(`Bizmation order ${nextId} failed: ${message}`);
                await this.prisma.bizmationStagedOrder.upsert({
                    where: {
                        organizationId_bizOrderId: {
                            organizationId: job.organizationId,
                            bizOrderId: nextId,
                        },
                    },
                    create: {
                        organizationId: job.organizationId,
                        jobId: job.id,
                        bizOrderId: nextId,
                        payload: {},
                        preview: undefined,
                        status: 'failed',
                        error: message,
                    },
                    update: {
                        jobId: job.id,
                        status: 'failed',
                        error: message,
                    },
                });
            }
            nextId += 1;
        }
        const latest = await this.prisma.bizmationImportJob.findUnique({
            where: { id: job.id },
            select: { status: true },
        });
        const paused = stopped || latest?.status === 'paused';
        const done = !paused && nextId > job.toId;
        await this.prisma.bizmationImportJob.update({
            where: { id: job.id },
            data: {
                nextId,
                fetchedCount: fetched,
                missingCount: missing,
                failedCount: failed,
                importedCount: imported,
                skippedCount: skipped,
                missingIds,
                status: paused ? 'paused' : done ? 'completed' : 'running',
                finishedAt: done ? new Date() : null,
            },
        });
    }
    async paceBizRequest() {
        const elapsed = Date.now() - this.lastBizRequestAt;
        if (elapsed < MIN_REQUEST_GAP_MS) {
            await sleep(MIN_REQUEST_GAP_MS - elapsed);
        }
        this.lastBizRequestAt = Date.now();
    }
    async fetchOrder(creds, orderId) {
        for (let attempt = 0; attempt < 5; attempt += 1) {
            await this.paceBizRequest();
            const res = await fetch(`${BIZ_BASE}/orders?order_id=${orderId}`, {
                headers: {
                    Authorization: `Bearer ${creds.accessToken}`,
                    'X-Api-Token': creds.apiToken,
                    Accept: 'application/json',
                },
            });
            const remaining = Number(res.headers.get('x-ratelimit-remaining') ?? '999');
            if (res.status === 429 || remaining <= 2) {
                const retry = Number(res.headers.get('retry-after') ?? '3');
                await sleep(Math.max(MIN_REQUEST_GAP_MS, retry * 1000));
                if (res.status === 429)
                    continue;
            }
            if (res.status === 404)
                return null;
            const json = (await res.json().catch(() => null));
            if (res.status === 404 || json?.message === 'Order not found!')
                return null;
            if (!res.ok || !json?.success) {
                throw new Error(json?.message || `Bizmation HTTP ${res.status}`);
            }
            const data = json.data;
            if (Array.isArray(data) && data[0] && typeof data[0] === 'object') {
                return data[0];
            }
            if (data && typeof data === 'object' && !Array.isArray(data)) {
                return data;
            }
            return null;
        }
        throw new Error('Bizmation rate limit retries exhausted');
    }
    buildPreview(order, fieldMap, statusMap) {
        const phone = (0, phone_util_1.normalizeBdPhone)(asString(readPath(order, fieldMap.customerPhone)));
        const bizStatus = asString(readPath(order, fieldMap.status));
        return {
            bizOrderId: asNumber(order.order_id),
            orderNo: asString(order.order_no),
            customerName: asString(readPath(order, fieldMap.customerName)),
            customerPhone: phone,
            statusFrom: bizStatus,
            statusTo: statusMap[bizStatus] || 'pending',
            grandTotal: asNumber(readPath(order, fieldMap.grandTotal)),
            createdAt: asString(readPath(order, fieldMap.createdAt)),
        };
    }
    async applyOrder(organizationId, order, fieldMap, statusMap, productMap) {
        const preview = this.buildPreview(order, fieldMap, statusMap);
        const phone = preview.customerPhone;
        if (!phone || phone.length < 10) {
            throw new common_1.BadRequestException('Customer phone missing or invalid');
        }
        const bizExternalId = String(preview.bizOrderId);
        const existing = await this.prisma.order.findFirst({
            where: {
                organizationId,
                OR: [
                    { websiteStoreId: null, externalOrderId: bizExternalId },
                    { orderNumber: `BZ-${preview.bizOrderId}` },
                ],
            },
            select: {
                id: true,
                customerId: true,
                deletedAt: true,
                status: true,
                stockDeductedAt: true,
            },
        });
        if (existing?.deletedAt) {
            return {
                skipped: true,
                updated: false,
                orderId: existing.id,
                customerId: existing.customerId,
                preview,
            };
        }
        const name = asString(readPath(order, fieldMap.customerName)) || 'Unknown customer';
        const address = asString(readPath(order, fieldMap.address));
        const area = asString(readPath(order, fieldMap.area));
        const district = asString(readPath(order, fieldMap.district));
        const email = asString(readPath(order, fieldMap.customerEmail)) || null;
        const altMobile = asString(readPath(order, fieldMap.altMobile)) || null;
        const source = asString(readPath(order, fieldMap.source)) || 'bizmation';
        const note = asString(readPath(order, fieldMap.note)) || null;
        const cancelReturnReason = asString(readPath(order, fieldMap.cancelReturnReason)) || null;
        const trackingLink = asString(readPath(order, fieldMap.trackingLink)) || null;
        const createdAt = parseBizDate(asString(readPath(order, fieldMap.createdAt)));
        const deliveryCharge = asNumber(readPath(order, fieldMap.deliveryCharge));
        const discount = asNumber(readPath(order, fieldMap.discount));
        const amount = asNumber(readPath(order, fieldMap.grandTotal));
        const paidAmount = asNumber(readPath(order, fieldMap.paidAmount));
        const amounts = asRecord(order.amounts);
        const codCharge = asNumber(amounts.cod_charge);
        const dueAmount = asNumber(amounts.due_amount);
        const courier = asRecord(order.courier);
        const courierPaidAt = asString(courier.paid_at) || null;
        const paymentStatus = paidAmount > 0 && amount > 0 && paidAmount >= amount
            ? 'paid'
            : paidAmount > 0
                ? 'partial'
                : 'cod';
        // Existing Order.notes — extra Bizmation bits with no dedicated columns.
        const noteParts = [];
        if (cancelReturnReason) {
            noteParts.push(`Cancel/return reason: ${cancelReturnReason}`);
        }
        if (codCharge > 0) {
            noteParts.push(`COD charge: ${codCharge}`);
        }
        if (dueAmount > 0) {
            noteParts.push(`Due amount: ${dueAmount}`);
        }
        if (courierPaidAt) {
            noteParts.push(`Courier paid at: ${courierPaidAt}`);
        }
        const internalNotes = noteParts.length ? noteParts.join('\n') : null;
        let customer = await this.prisma.customer.findFirst({
            where: { organizationId, phoneNormalized: phone },
        });
        if (!customer) {
            const count = await this.prisma.customer.count({ where: { organizationId } });
            customer = await this.prisma.customer.create({
                data: {
                    organizationId,
                    customerNumber: `CUS-${String(count + 1).padStart(5, '0')}`,
                    phoneNormalized: phone,
                    phone,
                    name,
                    email,
                    altMobile,
                    district: district || null,
                    area: area || null,
                    address: address || null,
                    source,
                },
            });
        }
        const items = Array.isArray(order.items) ? order.items : [];
        const lineRows = [];
        for (const raw of items) {
            const item = asRecord(raw);
            const qty = Math.max(1, Math.round(asNumber(item.quantity) || 1));
            const unitPrice = asNumber(item.unit_price);
            const lineDiscount = asNumber(item.discount);
            const isFree = Boolean(item.is_free);
            const baseName = asString(item.title) || 'Item';
            const productName = isFree && !/\bfree\b/i.test(baseName) ? `${baseName} (Free)` : baseName;
            const variationLabel = asString(item.variation) || null;
            const sku = asString(item.sku) || null;
            const linked = await this.resolveLineCatalog(organizationId, productMap, item, {
                productName: baseName,
                variationLabel,
                sku,
            });
            lineRows.push({
                organizationId,
                productId: linked.productId,
                variantId: linked.variantId,
                productName,
                variationLabel,
                sku: linked.sku || sku,
                quantity: qty,
                returnedQuantity: Math.max(0, Math.round(asNumber(item.returned_quantity))),
                unitPrice: isFree ? 0 : unitPrice,
                discount: lineDiscount,
                lineTotal: isFree
                    ? 0
                    : asNumber(item.total) || qty * unitPrice - lineDiscount,
            });
        }
        const subtotal = lineRows.reduce((sum, row) => sum + row.lineTotal, 0);
        const consignmentId = asString(courier.consignment_id) || null;
        if (existing) {
            return this.updateExistingOrder({
                organizationId,
                orderId: existing.id,
                previousCustomerId: existing.customerId,
                customerId: customer.id,
                preview,
                draft: {
                    name,
                    phone,
                    email,
                    altMobile,
                    note,
                    internalNotes,
                    trackingLink,
                    source,
                    address,
                    area,
                    district,
                    deliveryCharge,
                    discount,
                    amount,
                    paidAmount,
                    paymentStatus,
                    courierName: asString(courier.name) || null,
                    consignmentId,
                    courierStatus: asString(courier.status) || null,
                    cancelReturnReason,
                    lineRows,
                    subtotal,
                    bizOrderLabel: asString(order.order_no) || String(preview.bizOrderId),
                },
            });
        }
        const created = await this.prisma.$transaction(async (tx) => {
            const again = await tx.order.findFirst({
                where: {
                    organizationId,
                    OR: [
                        { websiteStoreId: null, externalOrderId: bizExternalId },
                        { orderNumber: `BZ-${preview.bizOrderId}` },
                    ],
                },
                select: { id: true, customerId: true },
            });
            if (again)
                return { skipped: true, order: again };
            const orderNumber = await this.orders.nextOrderNumber(organizationId, tx);
            const createdOrder = await tx.order.create({
                data: {
                    organizationId,
                    orderNumber,
                    status: preview.statusTo,
                    customerName: name,
                    customerPhone: phone,
                    customerEmail: email,
                    altMobile,
                    customerNote: note,
                    notes: internalNotes,
                    courierNote: trackingLink,
                    customerId: customer.id,
                    source,
                    itemsCount: lineRows.reduce((sum, row) => sum + row.quantity, 0) || 1,
                    subtotal,
                    discount,
                    deliveryCharge,
                    amount: amount || subtotal + deliveryCharge - discount,
                    paidAmount,
                    paymentStatus,
                    shippingArea: area || district || 'Unknown',
                    shippingAddress: address || null,
                    district: district || null,
                    courierProvider: asString(courier.name) || null,
                    courierConsignmentId: consignmentId,
                    courierTrackingCode: consignmentId,
                    courierStatus: asString(courier.status) || null,
                    externalOrderId: String(preview.bizOrderId),
                    externalStatus: preview.statusFrom || null,
                    createdAt: createdAt ?? undefined,
                    orderDate: createdAt ?? undefined,
                    lineItems: lineRows.length
                        ? { create: lineRows }
                        : {
                            create: [
                                {
                                    organizationId,
                                    productName: 'Imported item',
                                    quantity: 1,
                                    unitPrice: amount,
                                    lineTotal: amount,
                                },
                            ],
                        },
                    activities: {
                        create: {
                            organizationId,
                            type: 'note',
                            label: 'Imported from Bizmation',
                            description: [
                                `Bizmation order ${asString(order.order_no) || preview.bizOrderId}`,
                                cancelReturnReason ? `Reason: ${cancelReturnReason}` : null,
                                trackingLink ? `Track: ${trackingLink}` : null,
                            ]
                                .filter(Boolean)
                                .join(' · '),
                            actorName: 'Bizmation import',
                        },
                    },
                },
            });
            return { skipped: false, order: createdOrder };
        });
        if (created.skipped) {
            return this.updateExistingOrder({
                organizationId,
                orderId: created.order.id,
                previousCustomerId: created.order.customerId,
                customerId: customer.id,
                preview,
                draft: {
                    name,
                    phone,
                    email,
                    altMobile,
                    note,
                    internalNotes,
                    trackingLink,
                    source,
                    address,
                    area,
                    district,
                    deliveryCharge,
                    discount,
                    amount,
                    paidAmount,
                    paymentStatus,
                    courierName: asString(courier.name) || null,
                    consignmentId,
                    courierStatus: asString(courier.status) || null,
                    cancelReturnReason,
                    lineRows,
                    subtotal,
                    bizOrderLabel: asString(order.order_no) || String(preview.bizOrderId),
                },
            });
        }
        await this.refreshCustomerStats(organizationId, customer.id);
        return {
            skipped: false,
            updated: false,
            orderId: created.order.id,
            customerId: customer.id,
            preview,
        };
    }
    async updateExistingOrder(input) {
        const current = await this.prisma.order.findFirst({
            where: {
                id: input.orderId,
                organizationId: input.organizationId,
                deletedAt: null,
            },
            select: { id: true, status: true, stockDeductedAt: true },
        });
        if (!current) {
            return {
                skipped: true,
                updated: false,
                orderId: input.orderId,
                customerId: input.previousCustomerId,
                preview: input.preview,
            };
        }
        const draft = input.draft;
        const replaceLines = !current.stockDeductedAt;
        await this.prisma.$transaction(async (tx) => {
            if (replaceLines) {
                await tx.orderItem.deleteMany({
                    where: { orderId: current.id, organizationId: input.organizationId },
                });
            }
            else {
                const existingLines = await tx.orderItem.findMany({
                    where: { orderId: current.id, organizationId: input.organizationId },
                });
                for (const line of existingLines) {
                    const match = draft.lineRows.find((row) => row.productName === line.productName &&
                        (row.variationLabel || null) === (line.variationLabel || null));
                    if (!match)
                        continue;
                    await tx.orderItem.update({
                        where: { id: line.id },
                        data: { returnedQuantity: match.returnedQuantity },
                    });
                }
            }
            await tx.order.update({
                where: { id: current.id },
                data: {
                    customerName: draft.name,
                    customerPhone: draft.phone,
                    customerEmail: draft.email,
                    altMobile: draft.altMobile,
                    customerNote: draft.note,
                    notes: draft.internalNotes,
                    courierNote: draft.trackingLink,
                    customerId: input.customerId,
                    source: draft.source,
                    itemsCount: replaceLines
                        ? draft.lineRows.reduce((sum, row) => sum + row.quantity, 0) || 1
                        : undefined,
                    subtotal: replaceLines ? draft.subtotal : undefined,
                    discount: draft.discount,
                    deliveryCharge: draft.deliveryCharge,
                    amount: draft.amount ||
                        (replaceLines
                            ? draft.subtotal + draft.deliveryCharge - draft.discount
                            : undefined),
                    paidAmount: draft.paidAmount,
                    paymentStatus: draft.paymentStatus,
                    shippingArea: draft.area || draft.district || undefined,
                    shippingAddress: draft.address || null,
                    district: draft.district || undefined,
                    courierProvider: draft.courierName,
                    courierConsignmentId: draft.consignmentId,
                    courierTrackingCode: draft.consignmentId,
                    courierStatus: draft.courierStatus,
                    externalOrderId: String(input.preview.bizOrderId),
                    externalStatus: input.preview.statusFrom || null,
                    ...(replaceLines && draft.lineRows.length
                        ? { lineItems: { create: draft.lineRows } }
                        : {}),
                },
            });
            await tx.orderActivity.create({
                data: {
                    orderId: current.id,
                    organizationId: input.organizationId,
                    type: 'note',
                    label: 'Updated from Bizmation',
                    description: [
                        `Bizmation order ${draft.bizOrderLabel}`,
                        input.preview.statusFrom
                            ? `Status: ${input.preview.statusFrom}`
                            : null,
                        replaceLines ? null : 'Line quantities kept because stock was already cut',
                    ]
                        .filter(Boolean)
                        .join(' · '),
                    actorName: 'Bizmation import',
                },
            });
        });
        if (input.preview.statusTo && input.preview.statusTo !== current.status) {
            await this.orders.updateStatus(input.organizationId, current.id, input.preview.statusTo, { name: 'Bizmation import' }, {
                statusReason: draft.cancelReturnReason || undefined,
                requireStatusReason: false,
            });
        }
        await this.refreshCustomerStats(input.organizationId, input.customerId);
        if (input.previousCustomerId &&
            input.previousCustomerId !== input.customerId) {
            await this.refreshCustomerStats(input.organizationId, input.previousCustomerId);
        }
        return {
            skipped: false,
            updated: true,
            orderId: current.id,
            customerId: input.customerId,
            preview: input.preview,
        };
    }
    async refreshCustomerStats(organizationId, customerId) {
        const orders = await this.prisma.order.findMany({
            where: {
                organizationId,
                customerId,
                deletedAt: null,
                status: { not: 'incomplete' },
            },
            select: { status: true, amount: true, createdAt: true, orderDate: true },
            orderBy: { createdAt: 'asc' },
        });
        const deliveredStatuses = new Set([
            'delivered',
            'completed',
            'partial_delivered',
        ]);
        const failedStatuses = new Set([
            'failed',
            'returned',
            'pending_return',
            'cancelled',
        ]);
        const delivered = orders.filter((o) => deliveredStatuses.has(o.status)).length;
        const failed = orders.filter((o) => failedStatuses.has(o.status)).length;
        const spent = orders
            .filter((o) => deliveredStatuses.has(o.status))
            .reduce((sum, o) => sum + o.amount, 0);
        const dates = orders
            .map((o) => o.orderDate ?? o.createdAt)
            .sort((a, b) => a.getTime() - b.getTime());
        await this.prisma.customer.update({
            where: { id: customerId },
            data: {
                orderCount: orders.length,
                deliveredCount: delivered,
                failedCount: failed,
                totalSpent: spent,
                firstOrderAt: dates[0] ?? null,
                lastOrderAt: dates[dates.length - 1] ?? null,
            },
        });
    }
    async ensureConfig(organizationId) {
        const existing = await this.prisma.bizmationImportConfig.findUnique({
            where: { organizationId },
        });
        if (existing)
            return existing;
        return this.prisma.bizmationImportConfig.create({
            data: {
                organizationId,
                mode: 'manual',
                fieldMap: types_1.DEFAULT_BIZMATION_FIELD_MAP,
                statusMap: types_1.DEFAULT_BIZMATION_STATUS_MAP,
            },
        });
    }
    readCreds(enc) {
        if (!enc)
            return null;
        try {
            const parsed = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(enc));
            if (!parsed.accessToken || !parsed.apiToken)
                return null;
            return parsed;
        }
        catch {
            return null;
        }
    }
    mergeFieldMap(raw) {
        return { ...types_1.DEFAULT_BIZMATION_FIELD_MAP, ...asRecord(raw) };
    }
    mergeStatusMap(raw) {
        return { ...types_1.DEFAULT_BIZMATION_STATUS_MAP, ...asRecord(raw) };
    }
    mergeProductMap(raw) {
        const src = asRecord(raw);
        const out = {};
        for (const [key, value] of Object.entries(src)) {
            const entry = asRecord(value);
            const productId = asString(entry.productId);
            if (!key.trim() || !productId)
                continue;
            const variantId = asString(entry.variantId);
            out[key] = {
                productId,
                variantId: variantId || null,
            };
        }
        return out;
    }
    suggestCatalogMatch(row, catalog) {
        const sku = row.sku.trim().toLowerCase();
        if (sku) {
            for (const product of catalog) {
                const variant = product.variants.find((v) => v.sku.toLowerCase() === sku);
                if (variant) {
                    return { productId: product.id, variantId: variant.id };
                }
                if (product.sku.toLowerCase() === sku) {
                    return {
                        productId: product.id,
                        variantId: product.variants[0]?.id ?? null,
                    };
                }
            }
        }
        const title = row.title.trim().toLowerCase();
        const variation = row.variation.trim().toLowerCase();
        const byName = catalog.filter((p) => p.name.trim().toLowerCase() === title);
        if (byName.length === 1) {
            const product = byName[0];
            if (variation) {
                const variant = product.variants.find((v) => v.label.trim().toLowerCase() === variation) ??
                    null;
                if (variant) {
                    return { productId: product.id, variantId: variant.id };
                }
            }
            return {
                productId: product.id,
                variantId: product.variants.length === 1 ? product.variants[0].id : null,
            };
        }
        // Partial: title contains product name or vice versa (single hit only).
        const fuzzy = catalog.filter((p) => {
            const n = p.name.trim().toLowerCase();
            return n && (title.includes(n) || n.includes(title));
        });
        if (fuzzy.length === 1) {
            const product = fuzzy[0];
            const variant = variation
                ? product.variants.find((v) => v.label.trim().toLowerCase() === variation)
                : product.variants.length === 1
                    ? product.variants[0]
                    : undefined;
            return {
                productId: product.id,
                variantId: variant?.id ?? null,
            };
        }
        return null;
    }
    /** Auto mode holds an order when any line cannot link to a catalog product/variant. */
    async findUnmappedLines(organizationId, order, productMap) {
        const items = Array.isArray(order.items) ? order.items : [];
        if (!items.length)
            return ['No line items'];
        const missing = [];
        for (const raw of items) {
            const item = asRecord(raw);
            const productName = asString(item.title) || 'Item';
            const variationLabel = asString(item.variation) || null;
            const sku = asString(item.sku) || null;
            const linked = await this.resolveLineCatalog(organizationId, productMap, item, {
                productName,
                variationLabel,
                sku,
            });
            const needsVariant = Boolean(variationLabel?.trim()) ||
                (item.variation_id != null &&
                    String(item.variation_id).trim() !== '' &&
                    String(item.variation_id) !== '0');
            if (!linked.productId || (needsVariant && !linked.variantId)) {
                missing.push(variationLabel ? `${productName} / ${variationLabel}` : productName);
            }
        }
        return missing;
    }
    async resolveLineCatalog(organizationId, productMap, item, text) {
        const key = (0, types_1.bizmationProductKey)(item.product_id, item.variation_id);
        const nameKey = (0, types_1.bizmationProductNameKey)(text.productName, text.variationLabel);
        const mapped = productMap[key] ?? productMap[nameKey];
        if (mapped?.productId) {
            const product = await this.prisma.product.findFirst({
                where: { id: mapped.productId, organizationId, deletedAt: null },
                select: { id: true },
            });
            if (product) {
                let variant = null;
                if (mapped.variantId) {
                    variant = await this.prisma.productVariant.findFirst({
                        where: {
                            id: mapped.variantId,
                            organizationId,
                            productId: product.id,
                        },
                        select: { id: true, sku: true },
                    });
                }
                return {
                    productId: product.id,
                    variantId: variant?.id ?? null,
                    sku: variant?.sku ?? text.sku,
                };
            }
        }
        if (text.sku) {
            const bySku = await this.prisma.productVariant.findFirst({
                where: {
                    organizationId,
                    sku: { equals: text.sku, mode: 'insensitive' },
                    product: { deletedAt: null },
                },
                select: { id: true, productId: true, sku: true },
            });
            if (bySku) {
                return {
                    productId: bySku.productId,
                    variantId: bySku.id,
                    sku: bySku.sku,
                };
            }
        }
        const byName = await this.prisma.product.findFirst({
            where: {
                organizationId,
                deletedAt: null,
                name: { equals: text.productName, mode: 'insensitive' },
            },
            select: {
                id: true,
                variants: {
                    select: { id: true, label: true, sku: true },
                },
            },
        });
        if (byName) {
            const label = (text.variationLabel ?? '').trim().toLowerCase();
            const variant = label
                ? byName.variants.find((v) => v.label.trim().toLowerCase() === label)
                : byName.variants.length === 1
                    ? byName.variants[0]
                    : undefined;
            return {
                productId: byName.id,
                variantId: variant?.id ?? null,
                sku: variant?.sku ?? text.sku,
            };
        }
        return { productId: null, variantId: null, sku: text.sku };
    }
    mapJob(job) {
        const total = job.toId - job.fromId + 1;
        const processed = Math.min(total, Math.max(0, job.nextId - job.fromId));
        return {
            id: job.id,
            fromId: job.fromId,
            toId: job.toId,
            mode: job.mode,
            status: job.status,
            nextId: job.nextId,
            processed,
            total,
            fetchedCount: job.fetchedCount,
            missingCount: job.missingCount,
            failedCount: job.failedCount,
            importedCount: job.importedCount,
            skippedCount: job.skippedCount,
            missingIds: Array.isArray(job.missingIds) ? job.missingIds : [],
            missingIdsTruncated: job.missingCount >
                (Array.isArray(job.missingIds) ? job.missingIds.length : 0),
            lastError: job.lastError,
            createdAt: job.createdAt.toISOString(),
            finishedAt: job.finishedAt?.toISOString() ?? null,
        };
    }
};
exports.BizmationImportService = BizmationImportService;
exports.BizmationImportService = BizmationImportService = BizmationImportService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        orders_service_1.OrdersService])
], BizmationImportService);
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
