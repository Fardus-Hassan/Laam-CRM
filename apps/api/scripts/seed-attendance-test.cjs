const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();
  try {
    const org = await prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } });
    if (!org) {
      console.error('NO_ORG');
      process.exit(1);
    }
    const sn = `TESTADMS${Date.now().toString().slice(-6)}`;
    const device = await prisma.attendanceDevice.create({
      data: {
        organizationId: org.id,
        name: 'Test HQ SF2A',
        shortName: 'TEST',
        serialNumber: sn,
        brandName: 'ZKTeco',
        deviceModel: 'SenseFace 2A',
        locationName: 'HQ',
        enabled: true,
      },
    });
    await prisma.attendanceEmployee.upsert({
      where: {
        organizationId_devicePin: {
          organizationId: org.id,
          devicePin: '1001',
        },
      },
      create: {
        organizationId: org.id,
        devicePin: '1001',
        name: 'Test Rafi',
        employeeCode: 'EMP-TEST',
        department: 'IT',
      },
      update: { name: 'Test Rafi', isActive: true },
    });
    console.log(JSON.stringify({ orgId: org.id, serial: sn, deviceId: device.id }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
