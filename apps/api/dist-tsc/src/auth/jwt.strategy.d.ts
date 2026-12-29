import { Strategy } from 'passport-jwt';
import type { AuthUserPayload } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
type JwtPayload = {
    sub: string;
    email: string;
    role: string;
    organizationId: string | null;
};
declare const JwtStrategy_base: new (...args: [opt: import("passport-jwt").StrategyOptionsWithRequest] | [opt: import("passport-jwt").StrategyOptionsWithoutRequest]) => Strategy & {
    validate(...args: any[]): unknown;
};
export declare class JwtStrategy extends JwtStrategy_base {
    private readonly prisma;
    constructor(prisma: PrismaService);
    validate(payload: JwtPayload): Promise<AuthUserPayload>;
}
export {};
//# sourceMappingURL=jwt.strategy.d.ts.map