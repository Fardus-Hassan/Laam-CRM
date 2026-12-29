import { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionResolverService } from './permission-resolver.service';
declare const JwtAuthGuard_base: import("@nestjs/passport").Type<import("@nestjs/passport").IAuthGuard>;
export declare class JwtAuthGuard extends JwtAuthGuard_base {
    private readonly reflector;
    constructor(reflector: Reflector);
    canActivate(context: ExecutionContext): boolean | Promise<boolean> | import("rxjs").Observable<boolean>;
    handleRequest<TUser>(err: Error | null, user: TUser | false): TUser;
}
export declare class RolesGuard implements CanActivate {
    private readonly reflector;
    constructor(reflector: Reflector);
    canActivate(context: ExecutionContext): boolean;
}
export declare class PermissionsGuard implements CanActivate {
    private readonly reflector;
    private readonly permissionResolver;
    constructor(reflector: Reflector, permissionResolver: PermissionResolverService);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
export {};
//# sourceMappingURL=guards.d.ts.map