/**
 * A streaming replica answers reads but must not send SMS, book couriers,
 * or pull Woo. Callers skip that work while Postgres is in recovery.
 * Partial test doubles have no isWritable and are treated as the writer.
 */
export async function databaseIsWritable(prisma: {
  isWritable?: () => Promise<boolean>;
}): Promise<boolean> {
  if (typeof prisma.isWritable !== 'function') return true;
  return prisma.isWritable();
}
