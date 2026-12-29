import type { HealthResponse } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class AppService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    getHealth(): Promise<HealthResponse>;
}
//# sourceMappingURL=app.service.d.ts.map