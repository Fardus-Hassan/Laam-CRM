import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const rows = await prisma.leaveRequest.findMany({
  where: {
    OR: [
      { managerReviewerName: { not: null } },
      { reportingRole: { not: null } },
      { recommendedDays: { not: null } },
    ],
  },
  select: {
    id: true,
    status: true,
    managerReviewerName: true,
    managerReviewerCode: true,
    managerReviewerDesignation: true,
    reportingRole: true,
    recommendedDays: true,
    reviewedByUserId: true,
  },
  take: 10,
  orderBy: { updatedAt: 'desc' },
});

console.log(JSON.stringify(rows, null, 2));

const reviewerIds = [
  ...new Set(rows.map((r) => r.reviewedByUserId).filter(Boolean)),
];
if (reviewerIds.length) {
  const employees = await prisma.attendanceEmployee.findMany({
    where: { userId: { in: reviewerIds } },
    select: {
      userId: true,
      name: true,
      employeeCode: true,
      designation: true,
      isActive: true,
    },
  });
  console.log('profiles:', JSON.stringify(employees, null, 2));
}

await prisma.$disconnect();
