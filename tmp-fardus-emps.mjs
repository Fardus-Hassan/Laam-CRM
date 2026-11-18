import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('./node_modules/.pnpm/@prisma+client@5.22.0_prisma@5.22.0/node_modules/@prisma/client');

const env = fs.readFileSync('.env', 'utf8');
const get = (key) => {
  const m = env.match(new RegExp(`^${key}=(.*)$`, 'm'));
  return m ? m[1].replace(/^["']|["']$/g, '') : null;
};
process.env.DATABASE_URL =
  get('DATABASE_URL') || 'postgresql://laam:laam@localhost:5432/laam';

const prisma = new PrismaClient();
const emps = await prisma.attendanceEmployee.findMany({
  where: { name: { contains: 'Fardus', mode: 'insensitive' } },
  select: {
    id: true,
    name: true,
    devicePin: true,
    employeeCode: true,
    department: true,
    designation: true,
    joiningDate: true,
    managerUserId: true,
    userId: true,
    isActive: true,
    email: true,
  },
  orderBy: { devicePin: 'asc' },
});
console.log(JSON.stringify(emps, null, 2));

const leave = await prisma.leaveRequest.findFirst({
  where: { id: 'cmu9npo2z00035ho327f5jimu' },
  select: {
    id: true,
    employeeId: true,
    status: true,
    employee: {
      select: {
        id: true,
        name: true,
        devicePin: true,
        employeeCode: true,
        department: true,
        designation: true,
      },
    },
  },
});
console.log('leave', JSON.stringify(leave, null, 2));
await prisma.$disconnect();
