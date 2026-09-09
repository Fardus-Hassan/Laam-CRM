const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();
  try {
    const orgs = await prisma.organization.findMany({
      select: { id: true, slug: true, name: true },
      take: 20,
    });
    const users = await prisma.user.findMany({
      where: { organizationId: { not: null } },
      select: {
        id: true,
        email: true,
        systemRole: true,
        organizationId: true,
        status: true,
      },
      take: 30,
    });
    console.log(JSON.stringify({ orgs, users }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
