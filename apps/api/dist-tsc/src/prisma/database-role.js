"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.databaseIsWritable = databaseIsWritable;
/**
 * A streaming replica answers reads but must not send SMS, book couriers,
 * or pull Woo. Callers skip that work while Postgres is in recovery.
 * Partial test doubles have no isWritable and are treated as the writer.
 */
async function databaseIsWritable(prisma) {
    if (typeof prisma.isWritable !== 'function')
        return true;
    return prisma.isWritable();
}
