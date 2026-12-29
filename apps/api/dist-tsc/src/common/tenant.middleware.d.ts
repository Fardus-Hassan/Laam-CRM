import { NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { RequestWithAuth } from './decorators';
export declare class TenantMiddleware implements NestMiddleware {
    use(req: RequestWithAuth, _res: Response, next: NextFunction): void;
}
//# sourceMappingURL=tenant.middleware.d.ts.map