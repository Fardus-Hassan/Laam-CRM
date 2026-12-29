import type { Request } from 'express';
export type AuthUserPayload = {
    userId: string;
    email: string;
    /** Display name from User.name */
    name: string;
    systemRole: string;
    organizationId: string | null;
};
export type RequestWithAuth = Request & {
    user?: AuthUserPayload;
    tenantSlug?: string | null;
};
export declare const IS_PUBLIC_KEY = "isPublic";
export declare const Public: () => import("@nestjs/common").CustomDecorator<string>;
export declare const ROLES_KEY = "roles";
export declare const Roles: (...roles: string[]) => import("@nestjs/common").CustomDecorator<string>;
export declare const PERMISSIONS_KEY = "permissions";
export declare const RequirePermissions: (...permissions: string[]) => import("@nestjs/common").CustomDecorator<string>;
export declare const CurrentUser: (...dataOrPipes: unknown[]) => ParameterDecorator;
export declare const TenantSlug: (...dataOrPipes: unknown[]) => ParameterDecorator;
//# sourceMappingURL=decorators.d.ts.map