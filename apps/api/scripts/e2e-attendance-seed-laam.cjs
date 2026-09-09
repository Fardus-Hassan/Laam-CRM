const { PrismaClient } = require('@prisma/client');

const ORG_ID = '7fd1b132-b29a-463b-a3bd-6258d5f42470';
const USER_ID = '66bc7ce4-3417-45c1-b9b8-dd4efb5b9e88'; // e2e.admin@laam.test

async function main() {
  const prisma = new PrismaClient();
  try {
    const device = await prisma.attendanceDevice.upsert({
      where: { serialNumber: 'E2ELAAM9001' },
      create: {
        organizationId: ORG_ID,
        name: 'E2E Laam HQ',
        shortName: 'E2E',
        serialNumber: 'E2ELAAM9001',
        brandName: 'ZKTeco',
        deviceModel: 'SenseFace 2A',
        locationName: 'HQ',
        enabled: true,
      },
      update: { enabled: true, name: 'E2E Laam HQ', locationName: 'HQ' },
    });

    const emp = await prisma.attendanceEmployee.upsert({
      where: {
        organizationId_devicePin: { organizationId: ORG_ID, devicePin: '9001' },
      },
      create: {
        organizationId: ORG_ID,
        devicePin: '9001',
        name: 'E2E Rafi',
        employeeCode: 'E2E-01',
        department: 'IT',
        userId: USER_ID,
        isActive: true,
      },
      update: {
        name: 'E2E Rafi',
        userId: USER_ID,
        isActive: true,
        department: 'IT',
      },
    });

    await prisma.attendancePolicy.upsert({
      where: { organizationId: ORG_ID },
      create: {
        organizationId: ORG_ID,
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

    await prisma.attendancePunch.deleteMany({
      where: {
        organizationId: ORG_ID,
        devicePin: '9001',
        punchedAt: {
          gte: new Date('2026-09-01T00:00:00.000Z'),
          lte: new Date('2026-09-30T23:59:59.999Z'),
        },
      },
    });

    // Tue 9 Sep: late in + early out
    // Wed 10 Sep: on-time full day
    // Fri 11 Sep: weekend with no punch
    await prisma.attendancePunch.createMany({
      data: [
        {
          organizationId: ORG_ID,
          deviceId: device.id,
          serialNumber: device.serialNumber,
          devicePin: '9001',
          employeeId: emp.id,
          punchedAt: new Date('2026-09-09T04:25:00.000Z'),
          statusCode: 0,
          verifyType: 1,
        },
        {
          organizationId: ORG_ID,
          deviceId: device.id,
          serialNumber: device.serialNumber,
          devicePin: '9001',
          employeeId: emp.id,
          punchedAt: new Date('2026-09-09T12:00:00.000Z'),
          statusCode: 1,
          verifyType: 1,
        },
        {
          organizationId: ORG_ID,
          deviceId: device.id,
          serialNumber: device.serialNumber,
          devicePin: '9001',
          employeeId: emp.id,
          punchedAt: new Date('2026-09-10T04:05:00.000Z'),
          statusCode: 0,
          verifyType: 1,
        },
        {
          organizationId: ORG_ID,
          deviceId: device.id,
          serialNumber: device.serialNumber,
          devicePin: '9001',
          employeeId: emp.id,
          punchedAt: new Date('2026-09-10T13:05:00.000Z'),
          statusCode: 1,
          verifyType: 1,
        },
      ],
    });

    console.log(
      JSON.stringify(
        {
          orgId: ORG_ID,
          deviceId: device.id,
          serial: device.serialNumber,
          employeeId: emp.id,
          userId: USER_ID,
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
