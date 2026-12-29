"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_INCOMPLETE_EXCLUDE_STATUSES = void 0;
exports.isPluginIncompleteReason = isPluginIncompleteReason;
exports.pluginReasonSlug = pluginReasonSlug;
exports.normalizeWooSlug = normalizeWooSlug;
exports.emptyIncompleteSettings = emptyIncompleteSettings;
exports.parseIncompleteSettings = parseIncompleteSettings;
exports.readIncompleteSettings = readIncompleteSettings;
exports.writeIncompleteSettings = writeIncompleteSettings;
exports.statusInList = statusInList;
const types_1 = require("@laam/types");
const client_1 = require("@prisma/client");
exports.DEFAULT_INCOMPLETE_EXCLUDE_STATUSES = ['cancelled'];
const PLUGIN_REASON = /^plugin_[a-z0-9_]{1,32}$/;
function isPluginIncompleteReason(value) {
    return PLUGIN_REASON.test(value?.trim() ?? '');
}
/** Stable Incomplete reason for a configured website status. */
function pluginReasonSlug(wooSlug) {
    const clean = wooSlug
        .trim()
        .toLowerCase()
        .replace(/^wc-/, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 24);
    return `plugin_${clean || 'status'}`.slice(0, 40);
}
function normalizeWooSlug(value) {
    return String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/^wc-/, '')
        .replace(/[\s_]+/g, '-');
}
function emptyIncompleteSettings() {
    return {
        excludeStatusSlugs: [...exports.DEFAULT_INCOMPLETE_EXCLUDE_STATUSES],
        underIncompleteSlugs: [],
        websiteStatuses: [],
    };
}
function asRecord(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return {};
    return value;
}
function parseIncompleteSettings(raw) {
    const record = asRecord(raw);
    const parsed = types_1.incompleteSettingsSchema.safeParse(record.incomplete);
    if (!parsed.success)
        return emptyIncompleteSettings();
    const exclude = [
        ...new Set(parsed.data.excludeStatusSlugs
            .map((slug) => slug.trim().toLowerCase())
            .filter((slug) => slug && slug !== 'incomplete')),
    ];
    const underIncomplete = [
        ...new Set(parsed.data.underIncompleteSlugs
            .map((slug) => slug.trim().toLowerCase())
            .filter((slug) => slug && slug !== 'incomplete')),
    ];
    const seen = new Set();
    const websiteStatuses = [];
    for (const row of parsed.data.websiteStatuses) {
        const wooSlug = normalizeWooSlug(row.wooSlug);
        if (!wooSlug || seen.has(wooSlug))
            continue;
        seen.add(wooSlug);
        websiteStatuses.push({ wooSlug, label: row.label.trim() });
    }
    return { excludeStatusSlugs: exclude, underIncompleteSlugs: underIncomplete, websiteStatuses };
}
async function readIncompleteSettings(prisma, organizationId) {
    const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { settings: true },
    });
    return parseIncompleteSettings(org?.settings);
}
async function writeIncompleteSettings(prisma, organizationId, next) {
    const saved = parseIncompleteSettings({ incomplete: next });
    const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { settings: true },
    });
    const current = asRecord(org?.settings);
    await prisma.organization.update({
        where: { id: organizationId },
        data: {
            settings: {
                ...current,
                incomplete: saved,
            },
        },
    });
    return saved;
}
/** Prisma fragment: `"status" IN (...)` or FALSE when the list is empty. */
function statusInList(slugs) {
    const unique = [...new Set(slugs.map((slug) => slug.trim()).filter(Boolean))];
    if (!unique.length)
        return client_1.Prisma.sql `FALSE`;
    return client_1.Prisma.sql `"status" IN (${client_1.Prisma.join(unique)})`;
}
