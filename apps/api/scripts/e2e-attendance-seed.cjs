const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();
  try {
    const org = await prisma.organization.findFirst({
      orderBy: { createdAt: 'asc' },
    });
    if (!org) throw new Error('NO_ORG');

    const user = await prisma.user.findFirst({
      where: { organizationId: org.id, systemRole: 'org_admin' },
    });

    let device = await prisma.attendanceDevice.findFirst({
      where: { organizationId: org.id, serialNumber: { startsWith: 'E2E' } },
    });
    if (!device) {
      device = await prisma.attendanceDevice.create({
        data: {
          organizationId: org.id,
          name: 'E2E HQ Device',
          shortName: 'E2E',
          serialNumber: `E2E${Date.now().toString().slice(-8)}`,
          brandName: 'ZKTeco',
          deviceModel: 'SenseFace 2A',
          locationName: 'HQ',
          enabled: true,
        },
      });
    }

    let emp = await prisma.attendanceEmployee.findFirst({
      where: { organizationId: org.id, devicePin: '9001' },
    });
    if (!emp) {
      emp = await prisma.attendanceEmployee.create({
        data: {
          organizationId: org.id,
          devicePin: '9001',
          name: 'E2E Rafi',
          employeeCode: 'E2E-01',
          department: 'IT',
          userId: user?.id ?? null,
          isActive: true,
        },
      });
    } else if (user && !emp.userId) {
      emp = await prisma.attendanceEmployee.update({
        where: { id: emp.id },
        data: { userId: user.id },
      });
    }

    await prisma.attendancePolicy.upsert({
      where: { organizationId: org.id },
      create: {
        organizationId: org.id,
        workStartTime: '10:00',
        workEndTime: '19:00',
        lateGraceMinutes: 10,
        earlyLeaveGraceMinutes: 10,
        weekendDays: [5, 6],
        timezone: 'Asia/Dhaka',
      },
      update: {
        workStartTime: '10:00',
        workEndTime: '19:00',
        lateGraceMinutes: 10,
        earlyLeaveGraceMinutes: 10,
        weekendDays: [5, 6],
        timezone: 'Asia/Dhaka',
      },
    });

    // Clear old e2e punches for today range
    const day = '2026-09-09';
    await prisma.attendancePunch.deleteMany({
      where: {
        organizationId: org.id,
        devicePin: '9001',
        punchedAt: {
          gte: new Date('2026-09-09T00:00:00.000Z'),
          lte: new Date('2026-09-09T23:59:59.999Z'),
        },
      },
    });

    // Late in (10:25 Dhaka = 04:25 UTC), early out (18:00 Dhaka = 12:00 UTC)
    await prisma.attendancePunch.createMany({
      data: [
        {
          organizationId: org.id,
          deviceId: device.id,
          serialNumber: device.serialNumber,
          devicePin: '9001',
          employeeId: emp.id,
          punchedAt: new Date('2026-09-09T04:25:00.000Z'),
          statusCode: 0,
          verifyType: 1,
          rawLine: '9001\t2026-09-09 10:25:00\t0\t1',
        },
        {
          organizationId: org.id,
          deviceId: device.id,
          serialNumber: device.serialNumber,
          devicePin: '9001',
          employeeId: emp.id,
          punchedAt: new Date('2026-09-09T12:00:00.000Z'),
          statusCode: 1,
          verifyType: 1,
          rawLine: '9001\t2026-09-09 18:00:00\t1\t1',
        },
      ],
    });

    console.log(
      JSON.stringify(
        {
          orgId: org.id,
          orgSlug: org.slug,
          userId: user?.id ?? null,
          userEmail: user?.email ?? null,
          deviceId: device.id,
          serial: device.serialNumber,
          employeeId: emp.id,
          day,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
