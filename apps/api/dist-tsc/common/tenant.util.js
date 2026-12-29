"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPlatformDomain = getPlatformDomain;
exports.isPlatformCorsHost = isPlatformCorsHost;
exports.resolveTenantSlugFromRequest = resolveTenantSlugFromRequest;
exports.isEmailMockMode = isEmailMockMode;
exports.isEmailSmtpMode = isEmailSmtpMode;
exports.tenantWebUrl = tenantWebUrl;
function normalizeDomain(raw) {
    const value = (raw ?? '').trim().toLowerCase().replace(/^www\./, '');
    if (!value || value === 'localhost' || value === '127.0.0.1') {
        return null;
    }
    return value;
}
/** Apex hostname for the SaaS platform. Test/prod: set PLATFORM_DOMAIN (or WEB_URL). */
function getPlatformDomain() {
    const fromEnv = normalizeDomain(process.env['PLATFORM_DOMAIN']);
    if (fromEnv) {
        return fromEnv;
    }
    const webUrl = process.env['WEB_URL'];
    if (webUrl) {
        try {
            return normalizeDomain(new URL(webUrl).hostname);
        }
        catch {
            return null;
        }
    }
    return null;
}
function platformHosts() {
    const hosts = new Set(['localhost', '127.0.0.1']);
    const domain = getPlatformDomain();
    if (domain) {
        hosts.add(domain);
        hosts.add(`www.${domain}`);
    }
    else {
        hosts.add('laamcrm.com');
        hosts.add('www.laamcrm.com');
    }
    return hosts;
}
function isPlatformCorsHost(host) {
    const h = host.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h.endsWith('.localhost')) {
        return true;
    }
    const domain = getPlatformDomain() ?? 'laamcrm.com';
    if (h === domain || h === `www.${domain}` || h.endsWith(`.${domain}`)) {
        return true;
    }
    const extra = (process.env['CORS_ORIGINS'] ?? '')
        .split(',')
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
    return extra.some((item) => {
        if (item === h) {
            return true;
        }
        try {
            return new URL(item).hostname.toLowerCase() === h;
        }
        catch {
            return false;
        }
    });
}
function resolveTenantSlugFromRequest(req) {
    const header = req.headers['x-tenant-slug'];
    if (typeof header === 'string' && header.trim()) {
        return header.trim().toLowerCase();
    }
    const host = (req.headers.host ?? '').split(':')[0]?.toLowerCase() ?? '';
    if (!host || platformHosts().has(host)) {
        return null;
    }
    if (host.endsWith('.localhost')) {
        const slug = host.replace(/\.localhost$/, '');
        return slug || null;
    }
    const domain = getPlatformDomain();
    if (domain && host.endsWith(`.${domain}`)) {
        const slug = host.slice(0, -(domain.length + 1));
        return slug.split('.')[0] || null;
    }
    const parts = host.split('.');
    if (parts.length >= 3) {
        return parts[0] || null;
    }
    return null;
}
function isEmailMockMode() {
    return (process.env['EMAIL_MODE'] ?? 'mock') === 'mock';
}
function isEmailSmtpMode() {
    return (process.env['EMAIL_MODE'] ?? 'mock') === 'smtp';
}
function tenantWebUrl(slug) {
    const base = process.env['WEB_URL'] ?? 'http://localhost:3000';
    try {
        const url = new URL(base);
        if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
            return `${url.protocol}//${slug}.localhost:${url.port || '3000'}`;
        }
        const domain = getPlatformDomain() ?? url.hostname.replace(/^www\./, '');
        return `${url.protocol}//${slug}.${domain}`;
    }
    catch {
        return `http://${slug}.localhost:3000`;
    }
}
