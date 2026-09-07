const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.attendancePunch.findMany({
      where: { serialNumber: 'TESTADMS783245' },
      orderBy: { punchedAt: 'desc' },
      take: 5,
      include: { employee: true, device: true },
    });
    console.log(
      JSON.stringify(
        rows.map((x) => ({
          pin: x.devicePin,
          emp: x.employee?.name ?? null,
          device: x.device?.name ?? null,
          at: x.punchedAt,
          lastSeen: x.device?.lastSeenAt ?? null,
        })),
        null,
        2,
      ),
    );
    if (!rows.length) process.exit(2);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
