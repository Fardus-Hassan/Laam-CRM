import type { Request } from 'express';
/** Apex hostname for the SaaS platform. Test/prod: set PLATFORM_DOMAIN (or WEB_URL). */
export declare function getPlatformDomain(): string | null;
export declare function isPlatformCorsHost(host: string): boolean;
export declare function resolveTenantSlugFromRequest(req: Request): string | null;
export declare function isEmailMockMode(): boolean;
export declare function isEmailSmtpMode(): boolean;
export declare function tenantWebUrl(slug: string): string;
//# sourceMappingURL=tenant.util.d.ts.map