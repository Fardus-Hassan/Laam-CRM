"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JwtStrategy = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const passport_jwt_1 = require("passport-jwt");
const attendance_daily_util_1 = require("../crm/attendance-daily.util");
const prisma_service_1 = require("../prisma/prisma.service");
let JwtStrategy = class JwtStrategy extends (0, passport_1.PassportStrategy)(passport_jwt_1.Strategy) {
    constructor(prisma) {
        super({
            jwtFromRequest: passport_jwt_1.ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: process.env['JWT_SECRET'] ?? 'laam-dev-jwt-secret-change-me',
        });
        this.prisma = prisma;
    }
    async validate(payload) {
        if (!payload.sub) {
            throw new common_1.UnauthorizedException();
        }
        const user = await this.prisma.user.findUnique({
            where: { id: payload.sub },
            include: { organization: true },
        });
        if (!user) {
            throw new common_1.UnauthorizedException({
                code: 'ORG_DELETED',
                message: 'Account no longer exists',
            });
        }
        if (user.status === 'suspended') {
            throw new common_1.UnauthorizedException({
                code: 'USER_SUSPENDED',
                message: 'This account is suspended',
            });
        }
        if (user.organizationId) {
            if (!user.organization) {
                throw new common_1.UnauthorizedException({
                    code: 'ORG_DELETED',
                    message: 'This company account was removed',
                });
            }
            if (user.organization.status === 'suspended') {
                throw new common_1.UnauthorizedException({
                    code: 'ORG_SUSPENDED',
                    message: 'This company account is suspended',
                });
            }
            // Past last working day → suspend CRM access even mid-session.
            const employee = await this.prisma.attendanceEmployee.findFirst({
                where: {
                    organizationId: user.organizationId,
                    userId: user.id,
                    lastWorkingDate: { not: null },
                },
                select: { id: true, lastWorkingDate: true, isActive: true },
            });
            if (employee?.lastWorkingDate &&
                (0, attendance_daily_util_1.isPastLastWorkingDay)(employee.lastWorkingDate, (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE))) {
                await Promise.all([
                    this.prisma.user.updateMany({
                        where: {
                            id: user.id,
                            organizationId: user.organizationId,
                            status: { in: ['active', 'invited'] },
                        },
                        data: { status: 'suspended' },
                    }),
                    this.prisma.attendanceEmployee.updateMany({
                        where: {
                            id: employee.id,
                            organizationId: user.organizationId,
                            isActive: true,
                        },
                        data: { isActive: false },
                    }),
                ]);
                throw new common_1.UnauthorizedException({
                    code: 'USER_SUSPENDED',
                    message: 'This account is suspended',
                });
            }
        }
        return {
            userId: user.id,
            email: user.email,
            name: user.name,
            systemRole: user.systemRole,
            organizationId: user.organizationId,
        };
    }
};
exports.JwtStrategy = JwtStrategy;
exports.JwtStrategy = JwtStrategy = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], JwtStrategy);
