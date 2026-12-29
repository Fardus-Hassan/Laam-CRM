import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
export declare class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
    private readonly logger;
    private roleCheckedAt;
    private writable;
    private roleInflight;
    private lastLoggedWritable;
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
    /**
     * False while this Postgres is a streaming replica (`pg_is_in_recovery`).
     * A failed check is also false, so a replica is never treated as the writer.
     */
    isWritable(): Promise<boolean>;
    private readWritable;
}
//# sourceMappingURL=prisma.service.d.ts.map