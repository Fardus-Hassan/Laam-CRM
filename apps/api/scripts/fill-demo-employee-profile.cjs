const path = require('path');
try {
  require('dotenv').config({ path: path.join(__dirname, '../../../.env') });
} catch {
  // optional
}

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const demos = [
  {
    match: { devicePin: '1001' },
    data: {
      name: 'Ayesha Akter',
      employeeCode: 'EMP-1001',
      phone: '01711223344',
      department: 'Sales',
      designation: 'Senior Agent',
      joiningDate: '2024-06-15',
      employmentType: 'full_time',
      careerTrack: 'probation',
      careerTrackEndsOn: '2026-12-15',
      careerRemindDaysBefore: 14,
      nextPromotionOn: '2027-01-15',
      promotionRemindDaysBefore: 30,
      dateOfBirth: '1998-03-22',
      gender: 'female',
      nid: '1998123456789',
      address: 'House 12, Road 5, Banani, Dhaka-1213',
      emergencyContactName: 'Karim Uddin',
      emergencyContactPhone: '01899887766',
      workStartTime: '10:00',
      workEndTime: '19:00',
    },
  },
  {
    match: { devicePin: '1002' },
    data: {
      name: 'Rafiul Islam',
      employeeCode: 'EMP-1002',
      phone: '01755667788',
      department: 'Customer Care',
      designation: 'Support Agent',
      joiningDate: '2025-01-10',
      employmentType: 'full_time',
      careerTrack: 'probation',
      careerTrackEndsOn: '2026-07-10',
      careerRemindDaysBefore: 14,
      nextPromotionOn: '2026-08-01',
      promotionRemindDaysBefore: 30,
      dateOfBirth: '1999-11-05',
      gender: 'male',
      nid: '1999987654321',
      address: 'Flat 3B, Mirpur-10, Dhaka-1216',
      emergencyContactName: 'Nasrin Begum',
      emergencyContactPhone: '01911223344',
      workStartTime: '09:00',
      workEndTime: '18:00',
    },
  },
];

async function main() {
  for (const demo of demos) {
    const emp = await prisma.attendanceEmployee.findFirst({
      where: demo.match,
      orderBy: { updatedAt: 'desc' },
    });
    if (!emp) {
      console.log('Skip — not found', demo.match);
      continue;
    }
    const manager = await prisma.user.findFirst({
      where: {
        organizationId: emp.organizationId,
        name: { contains: 'Fardus' },
      },
      select: { id: true },
    });
    await prisma.attendanceEmployee.update({
      where: { id: emp.id },
      data: {
        ...demo.data,
        email: emp.email,
        ...(manager ? { managerUserId: manager.id } : {}),
      },
    });
    console.log('Updated', emp.devicePin, '->', demo.data.name);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
