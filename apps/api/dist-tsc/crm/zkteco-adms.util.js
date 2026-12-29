"use strict";
/**
 * ZKTeco ADMS / Push protocol helpers (ATTLOG parsing).
 * Lines are typically tab-separated: PIN\tYYYY-MM-DD HH:mm:ss\tstatus\tverify\t...
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseAttLogBody = parseAttLogBody;
exports.extractRawBody = extractRawBody;
function parsePunchTimestamp(raw) {
    const value = raw.trim();
    if (!value)
        return null;
    // Common: 2026-09-07 10:15:30
    const normalized = value.includes('T') ? value : value.replace(' ', 'T');
    const withZone = /Z$|[+-]\d{2}:?\d{2}$/.test(normalized)
        ? normalized
        : `${normalized}+06:00`;
    const date = new Date(withZone);
    if (Number.isNaN(date.getTime())) {
        const fallback = new Date(value);
        return Number.isNaN(fallback.getTime()) ? null : fallback;
    }
    return date;
}
function parseAttLogBody(body) {
    const lines = body
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    const out = [];
    for (const line of lines) {
        const parts = line.includes('\t') ? line.split('\t') : line.split(/\s+/);
        if (parts.length < 2)
            continue;
        const devicePin = (parts[0] ?? '').trim();
        const punchedAt = parsePunchTimestamp(parts[1] ?? '');
        if (!devicePin || !punchedAt)
            continue;
        const statusRaw = parts[2];
        const verifyRaw = parts[3];
        out.push({
            devicePin,
            punchedAt,
            statusCode: statusRaw != null && statusRaw !== '' && !Number.isNaN(Number(statusRaw))
                ? Number(statusRaw)
                : null,
            verifyType: verifyRaw != null && verifyRaw !== '' && !Number.isNaN(Number(verifyRaw))
                ? Number(verifyRaw)
                : null,
            rawLine: line,
        });
    }
    return out;
}
function extractRawBody(body) {
    if (typeof body === 'string')
        return body;
    if (Buffer.isBuffer(body))
        return body.toString('utf8');
    if (body == null)
        return '';
    if (typeof body === 'object') {
        // urlencoded accidentally parsed
        try {
            return JSON.stringify(body);
        }
        catch {
            return String(body);
        }
    }
    return String(body);
}
