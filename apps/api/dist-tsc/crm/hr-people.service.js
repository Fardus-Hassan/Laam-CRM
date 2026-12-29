"use strict";
var HrPeopleService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.HrPeopleService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
/**
 * Shared HR ↔ CRM people provisioning.
 * AttendanceEmployee is the org person record; User is optional CRM login.
 */
let HrPeopleService = HrPeopleService_1 = class HrPeopleService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(HrPeopleService_1.name);
    }
    async allocateDevicePin(organizationId) {
        const rows = await this.prisma.attendanceEmployee.findMany({
            where: { organizationId },
            select: { devicePin: true },
        });
        const used = new Set(rows.map((r) => r.devicePin));
        for (let n = 1001; n < 1_000_000; n += 1) {
            const pin = String(n);
            if (!used.has(pin))
                return pin;
        }
        throw new common_1.ConflictException('No free device PIN available');
    }
    /**
     * Ensure a CRM user has an AttendanceEmployee row (idempotent).
     * Prefer link-by-userId, then attach to unlinked employee with same email,
     * otherwise create a new employee.
     */
    async ensureEmployeeForUser(organizationId, user) {
        const existing = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId: user.id },
            select: { id: true },
        });
        if (existing) {
            return { created: false, linked: false, employeeId: existing.id };
        }
        const email = user.email.trim().toLowerCase();
        if (email) {
            const byEmail = await this.prisma.attendanceEmployee.findFirst({
                where: {
                    organizationId,
                    userId: null,
                    email: { equals: email, mode: 'insensitive' },
                },
                select: { id: true },
            });
            if (byEmail) {
                await this.prisma.attendanceEmployee.update({
                    where: { id: byEmail.id },
                    data: {
                        userId: user.id,
                        name: user.name.trim() || undefined,
                        email,
                        isActive: true,
                    },
                });
                this.logger.log(`Linked existing employee ${byEmail.id} to user ${user.id} via email`);
                return { created: false, linked: true, employeeId: byEmail.id };
            }
        }
        const devicePin = await this.allocateDevicePin(organizationId);
        try {
            const row = await this.prisma.attendanceEmployee.create({
                data: {
                    organizationId,
                    devicePin,
                    name: user.name.trim() || user.email,
                    email: email || null,
                    userId: user.id,
                    isActive: true,
                },
                select: { id: true },
            });
            this.logger.log(`Provisioned employee ${row.id} for user ${user.id} (PIN ${devicePin})`);
            return { created: true, linked: false, employeeId: row.id };
        }
        catch {
            const again = await this.prisma.attendanceEmployee.findFirst({
                where: { organizationId, userId: user.id },
                select: { id: true },
            });
            if (again)
                return { created: false, linked: false, employeeId: again.id };
            throw new common_1.ConflictException('Could not create employee profile for this user (PIN or link conflict)');
        }
    }
    async syncEmployeesFromUsers(organizationId) {
        const users = await this.prisma.user.findMany({
            where: {
                organizationId,
                status: { not: 'deleted' },
            },
            select: { id: true, name: true, email: true },
            orderBy: { name: 'asc' },
        });
        let created = 0;
        let alreadyLinked = 0;
        let linkedByEmail = 0;
        for (const user of users) {
            const result = await this.ensureEmployeeForUser(organizationId, user);
            if (result.created)
                created += 1;
            else if (result.linked)
                linkedByEmail += 1;
            else
                alreadyLinked += 1;
        }
        return { created, alreadyLinked, linkedByEmail };
    }
};
exports.HrPeopleService = HrPeopleService;
exports.HrPeopleService = HrPeopleService = HrPeopleService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], HrPeopleService);
