"use strict";
var AttendanceService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttendanceService = void 0;
exports.compareEmployeeIds = compareEmployeeIds;
exports.employedDuringRangeWhere = employedDuringRangeWhere;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const types_1 = require("@laam/types");
const types_2 = require("@laam/types");
const pagination_1 = require("../common/pagination");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
const attendance_report_util_1 = require("./attendance-report.util");
const attendance_daily_util_1 = require("./attendance-daily.util");
const employee_self_service_service_1 = require("./employee-self-service.service");
const employee_salary_account_util_1 = require("./employee-salary-account.util");
const hr_people_service_1 = require("./hr-people.service");
const leave_service_1 = require("./leave.service");
const notifications_service_1 = require("./notifications.service");
const object_storage_service_1 = require("./object-storage.service");
const payroll_activity_service_1 = require("./payroll-activity.service");
const rbac_service_1 = require("./rbac.service");
const roster_service_1 = require("./roster.service");
const zkteco_adms_util_1 = require("./zkteco-adms.util");
const ALERT_SCAN_MS = 15 * 60 * 1000;
const ALERT_NOTIFY_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const employeeIdCollator = new Intl.Collator('en', {
    numeric: true,
    sensitivity: 'base',
});
function countLabel(count, one, many) {
    if (count <= 0)
        return null;
    return `${count} ${count === 1 ? one : many}`;
}
function shortAttendanceDayLabel(ymd) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
    if (!match)
        return ymd;
    const months = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
    ];
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const day = Number(match[3]);
    const month = months[Number(match[2]) - 1] ?? match[2];
    // Noon Asia/Dhaka so weekday matches the org calendar day.
    const weekday = weekdays[new Date(`${ymd}T12:00:00+06:00`).getDay()] ?? '';
    return `${day} ${month}\n${weekday}`;
}
/** Natural order by Employee ID ("EMP-2" before "EMP-10"); rows without an ID go last. */
function compareEmployeeIds(a, b, dir = 'asc') {
    const codeA = a.employeeCode?.trim() ?? '';
    const codeB = b.employeeCode?.trim() ?? '';
    if (!codeA !== !codeB)
        return codeA ? -1 : 1;
    const sign = dir === 'desc' ? -1 : 1;
    return (sign *
        (employeeIdCollator.compare(codeA, codeB) ||
            employeeIdCollator.compare(a.devicePin, b.devicePin) ||
            employeeIdCollator.compare(a.name, b.name)));
}
let AttendanceService = AttendanceService_1 = class AttendanceService {
    constructor(prisma, notifications, leave, roster, storage, hrPeople, rbac, selfService, payrollActivity, permissions, moduleRef) {
        this.prisma = prisma;
        this.notifications = notifications;
        this.leave = leave;
        this.roster = roster;
        this.storage = storage;
        this.hrPeople = hrPeople;
        this.rbac = rbac;
        this.selfService = selfService;
        this.payrollActivity = payrollActivity;
        this.permissions = permissions;
        this.moduleRef = moduleRef;
        this.logger = new common_1.Logger(AttendanceService_1.name);
        this.alertScanTimer = null;
        this.employeeInclude = {
            user: { select: { name: true, email: true, status: true } },
            manager: { select: { name: true, email: true } },
        };
    }
    async actorCanManageAttendance(userId) {
        const perms = await this.permissions.resolveForUserId(userId);
        return (perms.includes('attendance.manage') || perms.includes('settings.manage'));
    }
    /** Active line manager for attendance routing (same rules as leave). */
    async resolveAttendanceManagerUserId(organizationId, managerUserId, actorUserId) {
        const id = managerUserId?.trim() || null;
        if (!id)
            return null;
        if (actorUserId?.trim() && id === actorUserId.trim())
            return null;
        const manager = await this.prisma.user.findFirst({
            where: { id, organizationId, status: 'active' },
            select: { id: true },
        });
        return manager?.id ?? null;
    }
    onModuleInit() {
        const runExitSweep = () => {
            if (process.env['NODE_ENV'] === 'test')
                return;
            void this.sweepExpiredEmploymentAccess().catch((error) => {
                this.logger.warn(`Employment exit sweep failed: ${error instanceof Error ? error.message : String(error)}`);
            });
        };
        this.alertScanTimer = setInterval(() => {
            void this.scanAndNotifyLateAbsent();
            runExitSweep();
        }, ALERT_SCAN_MS);
        if (typeof this.alertScanTimer.unref === 'function') {
            this.alertScanTimer.unref();
        }
        setTimeout(() => void this.scanAndNotifyLateAbsent(), 60_000).unref?.();
        setTimeout(runExitSweep, 90_000).unref?.();
    }
    onModuleDestroy() {
        if (this.alertScanTimer) {
            clearInterval(this.alertScanTimer);
            this.alertScanTimer = null;
        }
    }
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    getConnectionInfo(organizationId, publicApiBase) {
        const base = (publicApiBase ??
            process.env['PUBLIC_API_URL'] ??
            process.env['API_PUBLIC_URL'] ??
            process.env['NEXT_PUBLIC_API_URL'] ??
            '')
            .trim()
            .replace(/\/api\/?$/, '')
            .replace(/\/$/, '') ||
            `http://localhost:${process.env['PORT'] ?? '3333'}`;
        return {
            admsBaseUrl: base,
            admsPathHint: '/iclock/cdata',
            instructions: [
                'Open device Menu → Comm → Cloud / ADMS (or Cloud Server).',
                `Set Server Address to the host of: ${base}`,
                'Set Port to your API port (e.g. 3333 local, 443 for HTTPS).',
                'Enable Cloud / ADMS and save. Device path is usually /iclock/cdata.',
                'Add the device Serial Number in CRM first, then point the device here.',
                'Warning: changing the server URL may disconnect the device from Rysenova.',
            ],
            deviceCount: 0,
            enabledDeviceCount: 0,
        };
    }
    async getConnectionInfoWithCounts(organizationId) {
        const [deviceCount, enabledDeviceCount] = await Promise.all([
            this.prisma.attendanceDevice.count({ where: { organizationId } }),
            this.prisma.attendanceDevice.count({
                where: { organizationId, enabled: true },
            }),
        ]);
        return {
            ...this.getConnectionInfo(organizationId),
            deviceCount,
            enabledDeviceCount,
        };
    }
    mapDevice(row) {
        return {
            id: row.id,
            name: row.name,
            shortName: row.shortName,
            serialNumber: row.serialNumber,
            brandName: row.brandName,
            deviceModel: row.deviceModel,
            locationName: row.locationName,
            enabled: row.enabled,
            lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
            lastError: row.lastError,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async recordSalaryAccountChange(organizationId, row, before, changes, actorUserId) {
        if (Object.keys(changes).length === 0)
            return;
        await this.payrollActivity.record({
            organizationId,
            entityType: 'employee',
            entityId: row.id,
            action: 'salary_account_changed',
            label: `Salary account changed: ${row.name}`,
            description: (0, employee_salary_account_util_1.describeSalaryAccountChange)(before, changes),
            actorUserId,
        });
    }
    mapEmployee(row, view) {
        const paymentMethod = types_2.salaryPaymentMethodSchema.safeParse(row.paymentMethod);
        const revealAccount = view?.payrollAccess === true;
        const employmentType = row.employmentType === 'full_time' ||
            row.employmentType === 'part_time' ||
            row.employmentType === 'contract' ||
            row.employmentType === 'intern' ||
            row.employmentType === 'trainee'
            ? row.employmentType
            : null;
        const careerTrack = row.careerTrack === 'probation' ||
            row.careerTrack === 'intern' ||
            row.careerTrack === 'trainee' ||
            row.careerTrack === 'permanent' ||
            row.careerTrack === 'contract'
            ? row.careerTrack
            : null;
        const gender = row.gender === 'male' ||
            row.gender === 'female' ||
            row.gender === 'other' ||
            row.gender === 'prefer_not_to_say'
            ? row.gender
            : null;
        return {
            id: row.id,
            devicePin: row.devicePin,
            name: row.name,
            employeeCode: row.employeeCode,
            phone: row.phone,
            email: row.email ?? null,
            department: row.department,
            designation: row.designation ?? null,
            joiningDate: row.joiningDate ?? null,
            lastWorkingDate: row.lastWorkingDate ?? null,
            employmentType,
            dateOfBirth: row.dateOfBirth ?? null,
            gender,
            nid: row.nid ?? null,
            address: row.address ?? null,
            emergencyContactName: row.emergencyContactName ?? null,
            emergencyContactPhone: row.emergencyContactPhone ?? null,
            paymentMethod: paymentMethod.success ? paymentMethod.data : null,
            bankName: row.bankName ?? null,
            bankBranch: row.bankBranch ?? null,
            bankRoutingNumber: row.bankRoutingNumber ?? null,
            bankAccount: revealAccount ? (row.bankAccount ?? null) : (0, payroll_activity_service_1.maskAccount)(row.bankAccount),
            bankAccountMasked: !revealAccount && Boolean(row.bankAccount),
            imageUrl: row.imageUrl ?? null,
            userId: row.userId,
            userName: row.user?.name ?? null,
            userEmail: row.user?.email ?? null,
            userStatus: row.user?.status ?? null,
            managerUserId: row.managerUserId ?? null,
            managerName: row.manager?.name ?? null,
            managerEmail: row.manager?.email ?? null,
            careerTrack,
            careerTrackEndsOn: row.careerTrackEndsOn ?? null,
            careerRemindDaysBefore: row.careerRemindDaysBefore ?? null,
            nextPromotionOn: row.nextPromotionOn ?? null,
            promotionRemindDaysBefore: row.promotionRemindDaysBefore ?? null,
            isActive: row.isActive,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async resolveLinkedUser(organizationId, userId) {
        if (!userId)
            return null;
        const user = await this.prisma.user.findFirst({
            where: { id: userId, organizationId },
            select: { id: true, name: true, email: true },
        });
        if (!user)
            throw new common_1.BadRequestException('CRM user not found in this organization');
        return user;
    }
    async listDevices(organizationId) {
        const rows = await this.prisma.attendanceDevice.findMany({
            where: { organizationId },
            orderBy: [{ locationName: 'asc' }, { name: 'asc' }],
        });
        return rows.map((row) => this.mapDevice(row));
    }
    async createDevice(organizationId, payload) {
        const serialNumber = payload.serialNumber.trim().toUpperCase();
        const existing = await this.prisma.attendanceDevice.findUnique({
            where: { serialNumber },
        });
        if (existing) {
            throw new common_1.ConflictException(existing.organizationId === organizationId
                ? 'This serial number is already registered'
                : 'This serial number is already used by another organization');
        }
        const row = await this.prisma.attendanceDevice.create({
            data: {
                organizationId,
                name: payload.name.trim(),
                shortName: payload.shortName?.trim() || null,
                serialNumber,
                brandName: payload.brandName?.trim() || 'ZKTeco',
                deviceModel: payload.deviceModel?.trim() || null,
                locationName: payload.locationName?.trim() || null,
                enabled: payload.enabled ?? true,
            },
        });
        return this.mapDevice(row);
    }
    async updateDevice(organizationId, id, payload) {
        const current = await this.prisma.attendanceDevice.findFirst({
            where: { id, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Device not found');
        if (payload.serialNumber) {
            const serialNumber = payload.serialNumber.trim().toUpperCase();
            if (serialNumber !== current.serialNumber) {
                const clash = await this.prisma.attendanceDevice.findUnique({
                    where: { serialNumber },
                });
                if (clash)
                    throw new common_1.ConflictException('Serial number already in use');
            }
        }
        const row = await this.prisma.attendanceDevice.update({
            where: { id },
            data: {
                ...(payload.name != null ? { name: payload.name.trim() } : {}),
                ...(payload.shortName !== undefined
                    ? { shortName: payload.shortName?.trim() || null }
                    : {}),
                ...(payload.serialNumber != null
                    ? { serialNumber: payload.serialNumber.trim().toUpperCase() }
                    : {}),
                ...(payload.brandName != null
                    ? { brandName: payload.brandName.trim() || 'ZKTeco' }
                    : {}),
                ...(payload.deviceModel !== undefined
                    ? { deviceModel: payload.deviceModel?.trim() || null }
                    : {}),
                ...(payload.locationName !== undefined
                    ? { locationName: payload.locationName?.trim() || null }
                    : {}),
                ...(payload.enabled != null ? { enabled: payload.enabled } : {}),
            },
        });
        return this.mapDevice(row);
    }
    async deleteDevice(organizationId, id) {
        const current = await this.prisma.attendanceDevice.findFirst({
            where: { id, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Device not found');
        await this.prisma.attendanceDevice.delete({ where: { id } });
    }
    slugifyLabel(label) {
        return label
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '');
    }
    mapHrOption(row) {
        const kind = row.kind === 'designation' ? 'designation' : 'department';
        return {
            id: row.id,
            kind,
            label: row.label,
            slug: row.slug,
            sortOrder: row.sortOrder,
            isActive: row.isActive,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async ensureHrOption(organizationId, kind, label) {
        const trimmed = label?.trim();
        if (!trimmed)
            return;
        const slug = this.slugifyLabel(trimmed);
        if (!slug)
            return;
        const existing = await this.prisma.hrOrgOption.findUnique({
            where: {
                organizationId_kind_slug: { organizationId, kind, slug },
            },
        });
        if (existing) {
            if (!existing.isActive || existing.label !== trimmed) {
                await this.prisma.hrOrgOption.update({
                    where: { id: existing.id },
                    data: { isActive: true, label: trimmed },
                });
            }
            return;
        }
        const count = await this.prisma.hrOrgOption.count({
            where: { organizationId, kind },
        });
        await this.prisma.hrOrgOption.create({
            data: {
                organizationId,
                kind,
                label: trimmed,
                slug,
                sortOrder: count,
                isActive: true,
            },
        });
    }
    async listHrOptions(organizationId, kind, includeInactive = false) {
        const rows = await this.prisma.hrOrgOption.findMany({
            where: {
                organizationId,
                ...(kind ? { kind } : {}),
                ...(includeInactive ? {} : { isActive: true }),
            },
            orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
        });
        return rows.map((row) => this.mapHrOption(row));
    }
    async createHrOption(organizationId, payload) {
        const label = payload.label.trim();
        const slug = this.slugifyLabel(label);
        if (!slug)
            throw new common_1.BadRequestException('Label is required');
        const existing = await this.prisma.hrOrgOption.findUnique({
            where: {
                organizationId_kind_slug: {
                    organizationId,
                    kind: payload.kind,
                    slug,
                },
            },
        });
        if (existing) {
            const row = await this.prisma.hrOrgOption.update({
                where: { id: existing.id },
                data: {
                    label,
                    isActive: payload.isActive ?? true,
                    sortOrder: payload.sortOrder ?? existing.sortOrder,
                },
            });
            return this.mapHrOption(row);
        }
        const count = await this.prisma.hrOrgOption.count({
            where: { organizationId, kind: payload.kind },
        });
        try {
            const row = await this.prisma.hrOrgOption.create({
                data: {
                    organizationId,
                    kind: payload.kind,
                    label,
                    slug,
                    sortOrder: payload.sortOrder ?? count,
                    isActive: payload.isActive ?? true,
                },
            });
            return this.mapHrOption(row);
        }
        catch {
            throw new common_1.ConflictException('This option already exists');
        }
    }
    async updateHrOption(organizationId, id, payload) {
        const current = await this.prisma.hrOrgOption.findFirst({
            where: { id, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Option not found');
        const nextLabel = payload.label !== undefined ? payload.label.trim() : current.label;
        if (!nextLabel)
            throw new common_1.BadRequestException('Label is required');
        const nextSlug = payload.label !== undefined ? this.slugifyLabel(nextLabel) : current.slug;
        if (!nextSlug)
            throw new common_1.BadRequestException('Label is required');
        const employeeField = current.kind === 'designation' ? 'designation' : 'department';
        const renamed = nextLabel !== current.label;
        try {
            const row = await this.prisma.$transaction(async (tx) => {
                const updated = await tx.hrOrgOption.update({
                    where: { id },
                    data: {
                        label: nextLabel,
                        slug: nextSlug,
                        ...(payload.sortOrder !== undefined
                            ? { sortOrder: payload.sortOrder }
                            : {}),
                        ...(payload.isActive !== undefined
                            ? { isActive: payload.isActive }
                            : {}),
                    },
                });
                if (renamed) {
                    await tx.attendanceEmployee.updateMany({
                        where: {
                            organizationId,
                            [employeeField]: current.label,
                        },
                        data: { [employeeField]: nextLabel },
                    });
                }
                return updated;
            });
            return this.mapHrOption(row);
        }
        catch (error) {
            if (error instanceof common_1.ConflictException ||
                error instanceof common_1.BadRequestException) {
                throw error;
            }
            throw new common_1.ConflictException('Another option already uses this name');
        }
    }
    async deleteHrOption(organizationId, id) {
        const current = await this.prisma.hrOrgOption.findFirst({
            where: { id, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Option not found');
        await this.prisma.hrOrgOption.update({
            where: { id },
            data: { isActive: false },
        });
    }
    async employeeCounts(organizationId) {
        const [total, active] = await Promise.all([
            this.prisma.attendanceEmployee.count({ where: { organizationId } }),
            this.prisma.attendanceEmployee.count({
                where: { organizationId, isActive: true },
            }),
        ]);
        return { total, active, inactive: total - active };
    }
    async listActiveEmployeeIds(organizationId) {
        const rows = await this.prisma.attendanceEmployee.findMany({
            where: { organizationId, isActive: true },
            select: { id: true },
            orderBy: { name: 'asc' },
        });
        return rows.map((r) => r.id);
    }
    async listEmployees(organizationId, filters) {
        // Internal/compat helper only — never used by HTTP list endpoints.
        // Caps hard so accidental callers cannot dump the full org.
        const result = await this.listEmployeesPage(organizationId, {
            ...filters,
            page: 1,
            pageSize: Math.min(200, filters?.pageSize ?? 200),
        });
        return result.items;
    }
    async listEmployeesPage(organizationId, filters, view) {
        const q = filters?.q?.trim();
        const status = filters?.status ?? 'all';
        const department = filters?.department?.trim();
        const designation = filters?.designation?.trim();
        const crmAccess = filters?.crmAccess ?? 'all';
        const joinedFrom = filters?.joinedFrom?.trim();
        const joinedTo = filters?.joinedTo?.trim();
        const page = Math.max(1, filters?.page ?? 1);
        const pageSize = Math.min(200, Math.max(1, filters?.pageSize ?? 25));
        const sortBy = filters?.sortBy ?? 'name';
        const sortDir = filters?.sortDir === 'desc' ? 'desc' : 'asc';
        const where = {
            organizationId,
            ...(status === 'active' ? { isActive: true } : {}),
            ...(status === 'inactive' ? { isActive: false } : {}),
            ...(department ? { department } : {}),
            ...(designation ? { designation } : {}),
            ...(crmAccess === 'hr_only' ? { userId: null } : {}),
            ...(crmAccess === 'linked' ? { userId: { not: null } } : {}),
            ...(crmAccess === 'invited'
                ? { user: { is: { status: 'invited' } } }
                : {}),
            ...(crmAccess === 'active' ? { user: { is: { status: 'active' } } } : {}),
            ...(crmAccess === 'suspended'
                ? { user: { is: { status: 'suspended' } } }
                : {}),
            ...(joinedFrom || joinedTo
                ? {
                    joiningDate: {
                        ...(joinedFrom ? { gte: joinedFrom } : {}),
                        ...(joinedTo ? { lte: joinedTo } : {}),
                    },
                }
                : {}),
            ...(q
                ? {
                    OR: [
                        { name: { contains: q, mode: 'insensitive' } },
                        { employeeCode: { contains: q, mode: 'insensitive' } },
                        { phone: { contains: q, mode: 'insensitive' } },
                        { email: { contains: q, mode: 'insensitive' } },
                        { devicePin: { contains: q, mode: 'insensitive' } },
                        { department: { contains: q, mode: 'insensitive' } },
                        { designation: { contains: q, mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        if (sortBy === 'employeeId') {
            const keys = await this.prisma.attendanceEmployee.findMany({
                where,
                select: { id: true, employeeCode: true, devicePin: true, name: true },
            });
            keys.sort((a, b) => compareEmployeeIds(a, b, sortDir));
            const pageIds = keys
                .slice((page - 1) * pageSize, page * pageSize)
                .map((k) => k.id);
            const rows = pageIds.length
                ? await this.prisma.attendanceEmployee.findMany({
                    where: { organizationId, id: { in: pageIds } },
                    include: this.employeeInclude,
                })
                : [];
            const byId = new Map(rows.map((r) => [r.id, r]));
            return {
                items: pageIds
                    .map((id) => byId.get(id))
                    .filter((r) => Boolean(r))
                    .map((row) => this.mapEmployee(row, view)),
                total: keys.length,
                page,
                pageSize,
            };
        }
        const joiningSortDir = sortBy === 'tenure' ? (sortDir === 'asc' ? 'desc' : 'asc') : sortDir;
        const orderBy = sortBy === 'joiningDate' || sortBy === 'tenure'
            ? [
                { joiningDate: joiningSortDir },
                { name: 'asc' },
            ]
            : sortBy === 'status'
                ? [{ isActive: sortDir }, { name: 'asc' }]
                : sortBy === 'department'
                    ? [
                        { department: sortDir },
                        { name: 'asc' },
                    ]
                    : sortBy === 'designation'
                        ? [
                            { designation: sortDir },
                            { name: 'asc' },
                        ]
                        : [{ name: sortDir }];
        const [total, rows] = await Promise.all([
            this.prisma.attendanceEmployee.count({ where }),
            this.prisma.attendanceEmployee.findMany({
                where,
                include: this.employeeInclude,
                orderBy,
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => this.mapEmployee(row, view)),
            total,
            page,
            pageSize,
        };
    }
    async getEmployee(organizationId, employeeId, view) {
        const row = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId },
            include: this.employeeInclude,
        });
        return row ? this.mapEmployee(row, view) : null;
    }
    async createEmployee(organizationId, payload, invitedByUserId, view) {
        let linkedUserId = payload.userId ?? null;
        assertEmploymentWindow(payload.joiningDate, payload.lastWorkingDate);
        const salaryAccount = (0, employee_salary_account_util_1.salaryAccountChanges)(payload, null, view?.payrollAccess === true);
        if (payload.inviteCrmLogin) {
            if (linkedUserId) {
                throw new common_1.BadRequestException('Link an existing user or invite a new login — not both');
            }
            const invited = await this.rbac.createUser(organizationId, {
                name: payload.name?.trim() ||
                    payload.inviteCrmLogin.email.split('@')[0] ||
                    'User',
                email: payload.inviteCrmLogin.email,
                customRoleId: payload.inviteCrmLogin.customRoleId,
                systemRole: payload.inviteCrmLogin.systemRole ?? 'sales_rep',
                permissionGrants: [],
                permissionDenies: [],
            }, invitedByUserId);
            // createUser already ensures an employee — return that row after enriching profile
            const ensured = await this.prisma.attendanceEmployee.findFirst({
                where: { organizationId, userId: invited.id },
                include: this.employeeInclude,
            });
            if (!ensured) {
                throw new common_1.ConflictException('Invite succeeded but employee profile missing');
            }
            const pin = payload.devicePin?.trim() ||
                ensured.devicePin ||
                (await this.hrPeople.allocateDevicePin(organizationId));
            const managerUser = await this.resolveLinkedUser(organizationId, payload.managerUserId);
            if (managerUser && managerUser.id === invited.id) {
                throw new common_1.BadRequestException('Employee cannot be their own manager');
            }
            const row = await this.prisma.attendanceEmployee.update({
                where: { id: ensured.id },
                data: {
                    devicePin: pin,
                    name: payload.name?.trim() || invited.name,
                    employeeCode: payload.employeeCode?.trim() || null,
                    phone: payload.phone?.trim() || null,
                    email: payload.email?.trim() ||
                        payload.inviteCrmLogin.email.trim().toLowerCase(),
                    department: payload.department?.trim() || null,
                    designation: payload.designation?.trim() || null,
                    joiningDate: payload.joiningDate?.trim() || null,
                    lastWorkingDate: payload.lastWorkingDate?.trim() || null,
                    employmentType: payload.employmentType ?? null,
                    careerTrack: payload.careerTrack ?? null,
                    careerTrackEndsOn: payload.careerTrackEndsOn?.trim() || null,
                    careerRemindDaysBefore: payload.careerRemindDaysBefore ?? null,
                    nextPromotionOn: payload.nextPromotionOn?.trim() || null,
                    promotionRemindDaysBefore: payload.promotionRemindDaysBefore ?? null,
                    dateOfBirth: payload.dateOfBirth?.trim() || null,
                    gender: payload.gender ?? null,
                    nid: payload.nid?.trim() || null,
                    address: payload.address?.trim() || null,
                    emergencyContactName: payload.emergencyContactName?.trim() || null,
                    emergencyContactPhone: payload.emergencyContactPhone?.trim() || null,
                    ...salaryAccount,
                    managerUserId: managerUser?.id ?? null,
                    isActive: payload.isActive ?? true,
                },
                include: this.employeeInclude,
            });
            await Promise.all([
                this.ensureHrOption(organizationId, 'department', row.department),
                this.ensureHrOption(organizationId, 'designation', row.designation),
            ]);
            await this.recordSalaryAccountChange(organizationId, row, null, salaryAccount, invitedByUserId);
            await this.applyEmploymentExitIfDue(organizationId, row);
            return this.mapEmployee(await this.prisma.attendanceEmployee.findFirstOrThrow({
                where: { id: row.id },
                include: this.employeeInclude,
            }), view);
        }
        const devicePin = payload.devicePin?.trim() ||
            (await this.hrPeople.allocateDevicePin(organizationId));
        const linkedUser = await this.resolveLinkedUser(organizationId, linkedUserId);
        const managerUser = await this.resolveLinkedUser(organizationId, payload.managerUserId);
        if (linkedUser && managerUser && linkedUser.id === managerUser.id) {
            throw new common_1.BadRequestException('Employee cannot be their own manager');
        }
        const name = payload.name?.trim() || linkedUser?.name;
        if (!name)
            throw new common_1.BadRequestException('Name is required when no CRM user is linked');
        try {
            const row = await this.prisma.attendanceEmployee.create({
                data: {
                    organizationId,
                    devicePin,
                    name,
                    employeeCode: payload.employeeCode?.trim() || null,
                    phone: payload.phone?.trim() || null,
                    email: payload.email?.trim() || linkedUser?.email?.trim() || null,
                    department: payload.department?.trim() || null,
                    designation: payload.designation?.trim() || null,
                    joiningDate: payload.joiningDate?.trim() || null,
                    lastWorkingDate: payload.lastWorkingDate?.trim() || null,
                    employmentType: payload.employmentType ?? null,
                    careerTrack: payload.careerTrack ?? null,
                    careerTrackEndsOn: payload.careerTrackEndsOn?.trim() || null,
                    careerRemindDaysBefore: payload.careerRemindDaysBefore ?? null,
                    nextPromotionOn: payload.nextPromotionOn?.trim() || null,
                    promotionRemindDaysBefore: payload.promotionRemindDaysBefore ?? null,
                    dateOfBirth: payload.dateOfBirth?.trim() || null,
                    gender: payload.gender ?? null,
                    nid: payload.nid?.trim() || null,
                    address: payload.address?.trim() || null,
                    emergencyContactName: payload.emergencyContactName?.trim() || null,
                    emergencyContactPhone: payload.emergencyContactPhone?.trim() || null,
                    ...salaryAccount,
                    userId: linkedUser?.id ?? null,
                    managerUserId: managerUser?.id ?? null,
                    isActive: payload.isActive ?? true,
                },
                include: this.employeeInclude,
            });
            await Promise.all([
                this.ensureHrOption(organizationId, 'department', row.department),
                this.ensureHrOption(organizationId, 'designation', row.designation),
            ]);
            await this.recordSalaryAccountChange(organizationId, row, null, salaryAccount, invitedByUserId);
            await this.applyEmploymentExitIfDue(organizationId, row);
            return this.mapEmployee(await this.prisma.attendanceEmployee.findFirstOrThrow({
                where: { id: row.id },
                include: this.employeeInclude,
            }), view);
        }
        catch (error) {
            if (error instanceof common_1.BadRequestException)
                throw error;
            throw new common_1.ConflictException('Device PIN or CRM user is already linked to another attendance employee');
        }
    }
    async syncEmployeesFromUsers(organizationId) {
        return this.hrPeople.syncEmployeesFromUsers(organizationId);
    }
    async updateEmployee(organizationId, id, payload, invitedByUserId, view) {
        const current = await this.prisma.attendanceEmployee.findFirst({
            where: { id, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Employee not found');
        const salaryAccount = (0, employee_salary_account_util_1.salaryAccountChanges)(payload, current, view?.payrollAccess === true);
        if (payload.inviteCrmLogin) {
            if (current.userId) {
                throw new common_1.BadRequestException('This employee already has a CRM login linked');
            }
            const inviteEmail = payload.inviteCrmLogin.email.trim().toLowerCase();
            // Stamp email first so ensureEmployeeForUser links this row (not a duplicate)
            await this.prisma.attendanceEmployee.update({
                where: { id },
                data: {
                    email: inviteEmail,
                    name: payload.name?.trim() || current.name,
                },
            });
            const invited = await this.rbac.createUser(organizationId, {
                name: payload.name?.trim() || current.name,
                email: inviteEmail,
                customRoleId: payload.inviteCrmLogin.customRoleId,
                systemRole: payload.inviteCrmLogin.systemRole ?? 'sales_rep',
                permissionGrants: [],
                permissionDenies: [],
            }, invitedByUserId);
            payload = {
                ...payload,
                userId: invited.id,
                inviteCrmLogin: null,
                email: payload.email?.trim() || inviteEmail,
            };
        }
        const linkedUser = payload.userId === undefined
            ? undefined
            : await this.resolveLinkedUser(organizationId, payload.userId);
        const managerUser = payload.managerUserId === undefined
            ? undefined
            : await this.resolveLinkedUser(organizationId, payload.managerUserId);
        const nextUserId = linkedUser === undefined ? current.userId : (linkedUser?.id ?? null);
        const nextManagerId = managerUser === undefined
            ? current.managerUserId
            : (managerUser?.id ?? null);
        if (nextUserId && nextManagerId && nextUserId === nextManagerId) {
            throw new common_1.BadRequestException('Employee cannot be their own manager');
        }
        const nextJoining = payload.joiningDate !== undefined
            ? payload.joiningDate?.trim() || null
            : current.joiningDate;
        let nextLastWorking = payload.lastWorkingDate !== undefined
            ? payload.lastWorkingDate?.trim() || null
            : current.lastWorkingDate;
        // Deactivating without an exit date: last day on payroll = today, so the
        // final month's salary still generates for the days actually worked.
        if (payload.isActive === false && current.isActive && !nextLastWorking) {
            nextLastWorking = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        }
        // Rehire: reactivating clears the old exit date unless a different one is sent.
        if (payload.isActive === true &&
            !current.isActive &&
            nextLastWorking === current.lastWorkingDate) {
            nextLastWorking = null;
        }
        assertEmploymentWindow(nextJoining, nextLastWorking);
        try {
            const row = await this.prisma.attendanceEmployee.update({
                where: { id },
                data: {
                    ...(payload.devicePin != null
                        ? { devicePin: payload.devicePin.trim() }
                        : {}),
                    ...(payload.name !== undefined
                        ? {
                            name: payload.name?.trim() || linkedUser?.name || current.name,
                        }
                        : linkedUser
                            ? { name: current.name?.trim() ? current.name : linkedUser.name }
                            : {}),
                    ...(payload.employeeCode !== undefined
                        ? { employeeCode: payload.employeeCode?.trim() || null }
                        : {}),
                    ...(payload.phone !== undefined
                        ? { phone: payload.phone?.trim() || null }
                        : {}),
                    ...(payload.email !== undefined
                        ? { email: payload.email?.trim() || null }
                        : {}),
                    ...(payload.department !== undefined
                        ? { department: payload.department?.trim() || null }
                        : {}),
                    ...(payload.designation !== undefined
                        ? { designation: payload.designation?.trim() || null }
                        : {}),
                    ...(payload.joiningDate !== undefined
                        ? { joiningDate: payload.joiningDate?.trim() || null }
                        : {}),
                    ...(nextLastWorking !== current.lastWorkingDate
                        ? { lastWorkingDate: nextLastWorking }
                        : {}),
                    ...(payload.employmentType !== undefined
                        ? { employmentType: payload.employmentType ?? null }
                        : {}),
                    ...(payload.careerTrack !== undefined
                        ? { careerTrack: payload.careerTrack ?? null }
                        : {}),
                    ...(payload.careerTrackEndsOn !== undefined
                        ? { careerTrackEndsOn: payload.careerTrackEndsOn?.trim() || null }
                        : {}),
                    ...(payload.careerRemindDaysBefore !== undefined
                        ? { careerRemindDaysBefore: payload.careerRemindDaysBefore }
                        : {}),
                    ...(payload.nextPromotionOn !== undefined
                        ? { nextPromotionOn: payload.nextPromotionOn?.trim() || null }
                        : {}),
                    ...(payload.promotionRemindDaysBefore !== undefined
                        ? {
                            promotionRemindDaysBefore: payload.promotionRemindDaysBefore,
                        }
                        : {}),
                    ...(payload.dateOfBirth !== undefined
                        ? { dateOfBirth: payload.dateOfBirth?.trim() || null }
                        : {}),
                    ...(payload.gender !== undefined
                        ? { gender: payload.gender ?? null }
                        : {}),
                    ...(payload.nid !== undefined
                        ? { nid: payload.nid?.trim() || null }
                        : {}),
                    ...(payload.address !== undefined
                        ? { address: payload.address?.trim() || null }
                        : {}),
                    ...(payload.emergencyContactName !== undefined
                        ? {
                            emergencyContactName: payload.emergencyContactName?.trim() || null,
                        }
                        : {}),
                    ...(payload.emergencyContactPhone !== undefined
                        ? {
                            emergencyContactPhone: payload.emergencyContactPhone?.trim() || null,
                        }
                        : {}),
                    ...salaryAccount,
                    ...(payload.userId !== undefined
                        ? { userId: linkedUser?.id ?? null }
                        : {}),
                    ...(payload.managerUserId !== undefined
                        ? { managerUserId: managerUser?.id ?? null }
                        : {}),
                    ...(payload.isActive != null ? { isActive: payload.isActive } : {}),
                },
                include: this.employeeInclude,
            });
            if (payload.isActive === true && row.userId) {
                await this.prisma.user.updateMany({
                    where: {
                        id: row.userId,
                        organizationId,
                        status: 'suspended',
                    },
                    data: { status: 'active' },
                });
            }
            else if (payload.isActive === false && row.userId) {
                await this.prisma.user.updateMany({
                    where: {
                        id: row.userId,
                        organizationId,
                        status: { in: ['active', 'invited'] },
                    },
                    data: { status: 'suspended' },
                });
            }
            // Last working day already over → deactivate + suspend CRM login now.
            await this.applyEmploymentExitIfDue(organizationId, row);
            await Promise.all([
                this.ensureHrOption(organizationId, 'department', row.department),
                this.ensureHrOption(organizationId, 'designation', row.designation),
                this.selfService.recordHrEdit({
                    organizationId,
                    employeeId: row.id,
                    employeeUserId: row.userId,
                    actorUserId: invitedByUserId,
                    changes: (0, employee_self_service_service_1.diffProfileSnapshots)(current, row),
                }),
                this.recordSalaryAccountChange(organizationId, row, current, salaryAccount, invitedByUserId),
            ]);
            return this.mapEmployee(await this.prisma.attendanceEmployee.findFirstOrThrow({
                where: { id: row.id },
                include: this.employeeInclude,
            }), view);
        }
        catch (error) {
            if (error instanceof common_1.BadRequestException)
                throw error;
            throw new common_1.ConflictException('Device PIN or CRM user is already linked to another attendance employee');
        }
    }
    /**
     * After last working day (Asia/Dhaka), mark HR inactive and suspend CRM login.
     * Last working day itself remains allowed.
     */
    async applyEmploymentExitIfDue(organizationId, employee, now = new Date()) {
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(now, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (!(0, attendance_daily_util_1.isPastLastWorkingDay)(employee.lastWorkingDate, today))
            return false;
        const tasks = [];
        if (employee.isActive) {
            tasks.push(this.prisma.attendanceEmployee.updateMany({
                where: { id: employee.id, organizationId, isActive: true },
                data: { isActive: false },
            }));
        }
        if (employee.userId) {
            tasks.push(this.prisma.user.updateMany({
                where: {
                    id: employee.userId,
                    organizationId,
                    status: { in: ['active', 'invited'] },
                },
                data: { status: 'suspended' },
            }));
        }
        if (tasks.length)
            await Promise.all(tasks);
        return true;
    }
    /** Periodic: anyone whose last working day has passed loses CRM access. */
    async sweepExpiredEmploymentAccess(now = new Date()) {
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return 0;
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(now, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const rows = await this.prisma.attendanceEmployee.findMany({
            where: {
                lastWorkingDate: { not: null, lt: today },
                OR: [
                    { isActive: true },
                    { user: { is: { status: { in: ['active', 'invited'] } } } },
                ],
            },
            select: {
                id: true,
                organizationId: true,
                userId: true,
                lastWorkingDate: true,
                isActive: true,
            },
            take: 500,
        });
        let changed = 0;
        for (const row of rows) {
            const did = await this.applyEmploymentExitIfDue(row.organizationId, row, now);
            if (did)
                changed += 1;
        }
        if (changed > 0) {
            this.logger.log(`Employment exit: suspended/deactivated ${changed} employee(s) past last working day`);
        }
        return changed;
    }
    async deleteEmployee(organizationId, id) {
        const current = await this.prisma.attendanceEmployee.findFirst({
            where: { id, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Employee not found');
        if (!current.isActive)
            return;
        await this.prisma.$transaction(async (tx) => {
            await tx.attendanceEmployee.update({
                where: { id },
                data: {
                    isActive: false,
                    lastWorkingDate: current.lastWorkingDate ??
                        (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE),
                },
            });
            // Person left / deactivated → suspend CRM login (incl. unused invites)
            if (current.userId) {
                await tx.user.updateMany({
                    where: {
                        id: current.userId,
                        organizationId,
                        status: { in: ['active', 'invited'] },
                    },
                    data: { status: 'suspended' },
                });
            }
        });
    }
    /**
     * Hard-delete a mistaken / duplicate employee. Blocked when HR history exists.
     */
    async purgeEmployee(organizationId, id) {
        const current = await this.prisma.attendanceEmployee.findFirst({
            where: { id, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Employee not found');
        const empWhere = { organizationId, employeeId: id };
        const [punches, corrections, leaveRequests, usedBalances, rosterAssignments, salaryProfiles, payrollLines, purchases, careerEvents, assets, profileChanges,] = await Promise.all([
            this.prisma.attendancePunch.count({ where: empWhere }),
            this.prisma.attendanceCorrectionRequest.count({ where: empWhere }),
            this.prisma.leaveRequest.count({ where: empWhere }),
            this.prisma.leaveBalance.count({
                where: {
                    ...empWhere,
                    OR: [{ usedDays: { gt: 0 } }, { pendingDays: { gt: 0 } }],
                },
            }),
            this.prisma.rosterAssignment.count({ where: empWhere }),
            this.prisma.employeeSalaryProfile.count({ where: empWhere }),
            this.prisma.payrollLine.count({ where: empWhere }),
            this.prisma.staffProductPurchase.count({ where: empWhere }),
            this.prisma.employeeCareerEvent.count({ where: empWhere }),
            this.prisma.employeeAsset.count({ where: empWhere }),
            this.prisma.employeeProfileChangeRequest.count({ where: empWhere }),
        ]);
        const blockers = [
            countLabel(punches, 'attendance punch', 'attendance punches'),
            countLabel(corrections, 'correction request', 'correction requests'),
            countLabel(leaveRequests, 'leave request', 'leave requests'),
            countLabel(usedBalances, 'leave balance in use', 'leave balances in use'),
            countLabel(rosterAssignments, 'roster assignment', 'roster assignments'),
            countLabel(salaryProfiles, 'salary profile', 'salary profiles'),
            countLabel(payrollLines, 'payroll record', 'payroll records'),
            countLabel(purchases, 'staff purchase', 'staff purchases'),
            countLabel(careerEvents, 'career event', 'career events'),
            countLabel(assets, 'asset', 'assets'),
            countLabel(profileChanges, 'profile change request', 'profile change requests'),
        ].filter((item) => Boolean(item));
        if (blockers.length > 0) {
            throw new common_1.ConflictException(`Cannot delete “${current.name}”. They already have ${blockers.join(', ')}. Deactivate instead if they left. For a duplicate, delete the copy that has no history.`);
        }
        const imageKey = current.imageKey;
        await this.prisma.attendanceEmployee.delete({ where: { id: current.id } });
        if (imageKey) {
            await this.storage.deleteObject(imageKey).catch(() => undefined);
        }
    }
    async uploadEmployeePhoto(organizationId, id, file, actorUserId, view) {
        const current = await this.prisma.attendanceEmployee.findFirst({
            where: { id, organizationId },
        });
        if (!current)
            throw new common_1.NotFoundException('Employee not found');
        const uploaded = await this.storage.uploadEmployeePhoto(organizationId, id, file);
        const previousKey = current.imageKey;
        const row = await this.prisma.attendanceEmployee.update({
            where: { id },
            data: { imageUrl: uploaded.url, imageKey: uploaded.key },
            include: this.employeeInclude,
        });
        if (previousKey && previousKey !== uploaded.key) {
            await this.storage.deleteObject(previousKey).catch(() => undefined);
        }
        await this.selfService.recordHrEdit({
            organizationId,
            employeeId: row.id,
            employeeUserId: row.userId,
            actorUserId,
            changes: (0, employee_self_service_service_1.diffProfileSnapshots)(current, row),
        });
        return this.mapEmployee(row, view);
    }
    async listPunches(organizationId, options = {}) {
        const hasRange = Boolean(options.from && options.to);
        const limit = Math.min(Math.max(options.limit ?? (hasRange ? 500 : 50), 1), hasRange ? 2000 : 200);
        const punchedAt = options.from && options.to
            ? {
                gte: new Date(`${options.from}T00:00:00.000+06:00`),
                lte: new Date(`${options.to}T23:59:59.999+06:00`),
            }
            : undefined;
        const rows = await this.prisma.attendancePunch.findMany({
            where: {
                organizationId,
                deletedAt: null,
                ...(options.deviceId ? { deviceId: options.deviceId } : {}),
                ...(options.devicePin ? { devicePin: options.devicePin } : {}),
                ...(options.manualOnly ? { serialNumber: 'MANUAL' } : {}),
                ...(punchedAt ? { punchedAt } : {}),
            },
            include: {
                device: { select: { name: true, locationName: true } },
                employee: { select: { name: true } },
            },
            orderBy: { punchedAt: 'desc' },
            take: limit,
        });
        return rows.map((row) => ({
            id: row.id,
            serialNumber: row.serialNumber,
            devicePin: row.devicePin,
            deviceId: row.deviceId,
            deviceName: row.device?.name ?? null,
            locationName: row.device?.locationName ?? null,
            employeeId: row.employeeId,
            employeeName: row.employee?.name ?? null,
            punchedAt: row.punchedAt.toISOString(),
            statusCode: row.statusCode,
            verifyType: row.verifyType,
            createdAt: row.createdAt.toISOString(),
        }));
    }
    async ingestAttLog(serialNumberRaw, body) {
        const serialNumber = serialNumberRaw.trim().toUpperCase();
        if (!serialNumber)
            return { accepted: 0 };
        const device = await this.prisma.attendanceDevice.findUnique({
            where: { serialNumber },
        });
        if (!device || !device.enabled) {
            return { accepted: 0 };
        }
        await this.prisma.attendanceDevice.update({
            where: { id: device.id },
            data: { lastSeenAt: new Date(), lastError: null },
        });
        const parsed = (0, zkteco_adms_util_1.parseAttLogBody)(body);
        if (!parsed.length)
            return { accepted: 0 };
        const pins = [...new Set(parsed.map((p) => p.devicePin))];
        const employees = await this.prisma.attendanceEmployee.findMany({
            where: {
                organizationId: device.organizationId,
                devicePin: { in: pins },
                isActive: true,
            },
        });
        const employeeByPin = new Map(employees.map((e) => [e.devicePin, e]));
        let accepted = 0;
        const lateSmsEvents = [];
        for (const punch of parsed) {
            try {
                const row = await this.prisma.attendancePunch.create({
                    data: {
                        organizationId: device.organizationId,
                        deviceId: device.id,
                        serialNumber,
                        devicePin: punch.devicePin,
                        employeeId: employeeByPin.get(punch.devicePin)?.id ?? null,
                        punchedAt: punch.punchedAt,
                        statusCode: punch.statusCode,
                        verifyType: punch.verifyType,
                        rawLine: punch.rawLine.slice(0, 500),
                    },
                });
                accepted += 1;
                if (row.employeeId) {
                    lateSmsEvents.push({
                        employeeId: row.employeeId,
                        workDate: (0, attendance_daily_util_1.formatDateInTimeZone)(row.punchedAt, attendance_daily_util_1.ATTENDANCE_TIMEZONE),
                    });
                }
            }
            catch {
                // duplicate unique → ignore (idempotent)
            }
        }
        this.queueLateSms(device.organizationId, lateSmsEvents);
        return { accepted };
    }
    async touchDevice(serialNumberRaw) {
        const serialNumber = serialNumberRaw.trim().toUpperCase();
        if (!serialNumber)
            return false;
        const device = await this.prisma.attendanceDevice.findUnique({
            where: { serialNumber },
        });
        if (!device || !device.enabled)
            return false;
        await this.prisma.attendanceDevice.update({
            where: { id: device.id },
            data: { lastSeenAt: new Date(), lastError: null },
        });
        return true;
    }
    async simulatePunch(organizationId, deviceId, payload) {
        const device = await this.prisma.attendanceDevice.findFirst({
            where: { id: deviceId, organizationId },
        });
        if (!device)
            throw new common_1.NotFoundException('Device not found');
        if (!device.enabled)
            throw new common_1.BadRequestException('Device is disabled');
        const punchedAt = payload.punchedAt
            ? new Date(payload.punchedAt)
            : new Date();
        // Keep explicit Z so ATTLOG parse does not reinterpret UTC digits as Asia/Dhaka local.
        const stamp = `${punchedAt.toISOString().slice(0, 19).replace('T', ' ')}Z`;
        const body = [
            payload.devicePin.trim(),
            stamp,
            String(payload.statusCode ?? 0),
            String(payload.verifyType ?? 1),
        ].join('\t');
        const parsed = (0, zkteco_adms_util_1.parseAttLogBody)(body);
        const normalizedAt = parsed[0]?.punchedAt ?? punchedAt;
        const result = await this.ingestAttLog(device.serialNumber, body);
        const existing = await this.prisma.attendancePunch.findFirst({
            where: {
                organizationId,
                serialNumber: device.serialNumber,
                devicePin: payload.devicePin.trim(),
                punchedAt: normalizedAt,
                deletedAt: null,
            },
            include: {
                device: { select: { name: true, locationName: true } },
                employee: { select: { name: true } },
            },
        });
        if (!existing) {
            throw new common_1.BadRequestException(result.accepted
                ? 'Punch saved but could not be loaded'
                : 'Simulate punch was not accepted');
        }
        return {
            id: existing.id,
            serialNumber: existing.serialNumber,
            devicePin: existing.devicePin,
            deviceId: existing.deviceId,
            deviceName: existing.device?.name ?? null,
            locationName: existing.device?.locationName ?? null,
            employeeId: existing.employeeId,
            employeeName: existing.employee?.name ?? null,
            punchedAt: existing.punchedAt.toISOString(),
            statusCode: existing.statusCode,
            verifyType: existing.verifyType,
            createdAt: existing.createdAt.toISOString(),
        };
    }
    /**
     * HR correction punch in Bangladesh local date+time (fixed UTC+6).
     * Stored with serialNumber MANUAL for audit via rawLine.
     */
    async createManualPunch(organizationId, actorUserId, payload) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { id: payload.employeeId, organizationId, isActive: true },
        });
        if (!employee)
            throw new common_1.NotFoundException('Employee not found');
        const punchedAt = new Date(`${payload.date}T${payload.time}:00+06:00`);
        if (Number.isNaN(punchedAt.getTime())) {
            throw new common_1.BadRequestException('Invalid date/time');
        }
        const todayBd = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (payload.date > todayBd) {
            throw new common_1.BadRequestException('Cannot add a punch in the future');
        }
        const note = payload.note.trim();
        try {
            const row = await this.prisma.attendancePunch.create({
                data: {
                    organizationId,
                    deviceId: null,
                    serialNumber: 'MANUAL',
                    devicePin: employee.devicePin,
                    employeeId: employee.id,
                    punchedAt,
                    statusCode: 0,
                    verifyType: 1,
                    rawLine: `manual|${actorUserId}|${note}`.slice(0, 500),
                },
                include: {
                    device: { select: { name: true, locationName: true } },
                    employee: { select: { name: true } },
                },
            });
            this.queueLateSms(organizationId, [
                { employeeId: employee.id, workDate: payload.date },
            ]);
            return {
                id: row.id,
                serialNumber: row.serialNumber,
                devicePin: row.devicePin,
                deviceId: row.deviceId,
                deviceName: row.device?.name ?? 'Manual',
                locationName: row.device?.locationName ?? null,
                employeeId: row.employeeId,
                employeeName: row.employee?.name ?? employee.name,
                punchedAt: row.punchedAt.toISOString(),
                statusCode: row.statusCode,
                verifyType: row.verifyType,
                createdAt: row.createdAt.toISOString(),
            };
        }
        catch {
            throw new common_1.ConflictException('A punch already exists for this employee at that exact time');
        }
    }
    async updateManualPunch(organizationId, punchId, actorUserId, payload) {
        const row = await this.prisma.attendancePunch.findFirst({
            where: { id: punchId, organizationId, deletedAt: null },
            include: {
                device: { select: { name: true, locationName: true } },
                employee: { select: { name: true } },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Punch not found');
        if (row.serialNumber !== 'MANUAL') {
            throw new common_1.BadRequestException('Only manual correction punches can be edited. Device punches stay for audit.');
        }
        const punchedAt = new Date(`${payload.date}T${payload.time}:00+06:00`);
        if (Number.isNaN(punchedAt.getTime())) {
            throw new common_1.BadRequestException('Invalid date/time');
        }
        const todayBd = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (payload.date > todayBd) {
            throw new common_1.BadRequestException('Cannot set a punch in the future');
        }
        const note = payload.note.trim();
        try {
            const updated = await this.prisma.attendancePunch.update({
                where: { id: row.id },
                data: {
                    punchedAt,
                    rawLine: `manual|${actorUserId}|${note}|edited`.slice(0, 500),
                },
                include: {
                    device: { select: { name: true, locationName: true } },
                    employee: { select: { name: true } },
                },
            });
            if (updated.employeeId) {
                this.queueLateSms(organizationId, [
                    {
                        employeeId: updated.employeeId,
                        workDate: (0, attendance_daily_util_1.formatDateInTimeZone)(row.punchedAt, attendance_daily_util_1.ATTENDANCE_TIMEZONE),
                    },
                    { employeeId: updated.employeeId, workDate: payload.date },
                ]);
            }
            return {
                id: updated.id,
                serialNumber: updated.serialNumber,
                devicePin: updated.devicePin,
                deviceId: updated.deviceId,
                deviceName: updated.device?.name ?? 'Manual',
                locationName: updated.device?.locationName ?? null,
                employeeId: updated.employeeId,
                employeeName: updated.employee?.name ?? row.employee?.name ?? null,
                punchedAt: updated.punchedAt.toISOString(),
                statusCode: updated.statusCode,
                verifyType: updated.verifyType,
                createdAt: updated.createdAt.toISOString(),
            };
        }
        catch {
            throw new common_1.ConflictException('A punch already exists for this employee at that exact time');
        }
    }
    queueLateSms(organizationId, events) {
        const unique = [];
        const seen = new Set();
        for (const event of events) {
            if (!event.employeeId || !event.workDate)
                continue;
            const key = `${event.employeeId}:${event.workDate}`;
            if (seen.has(key))
                continue;
            seen.add(key);
            unique.push(event);
        }
        if (!unique.length || !this.moduleRef)
            return;
        try {
            // Loaded lazily so punch saving does not depend on the SMS service at startup.
            const { LateSmsService } = require('./late-sms.service');
            this.moduleRef
                .get(LateSmsService, { strict: false })
                .noteEmployees(organizationId, unique);
        }
        catch (error) {
            this.logger.warn(`Late SMS not queued: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async deletePunch(organizationId, punchId, deletedByUserId) {
        const row = await this.prisma.attendancePunch.findFirst({
            where: { id: punchId, organizationId, deletedAt: null },
        });
        if (!row)
            throw new common_1.NotFoundException('Punch not found');
        if (row.serialNumber !== 'MANUAL') {
            throw new common_1.BadRequestException('Only manual correction punches can be deleted. Device punches stay for audit.');
        }
        await this.prisma.attendancePunch.update({
            where: { id: punchId },
            data: {
                deletedAt: new Date(),
                deletedByUserId,
                rawLine: `${row.rawLine ?? 'manual'}|deleted_by:${deletedByUserId}`,
            },
        });
        if (row.employeeId) {
            this.queueLateSms(organizationId, [
                {
                    employeeId: row.employeeId,
                    workDate: (0, attendance_daily_util_1.formatDateInTimeZone)(row.punchedAt, attendance_daily_util_1.ATTENDANCE_TIMEZONE),
                },
            ]);
        }
    }
    /**
     * Like createManualPunch, but if an active MANUAL punch already exists at that
     * exact time, treat as already applied (correction approve idempotency).
     */
    async createManualPunchIfAbsent(organizationId, actorUserId, payload) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { id: payload.employeeId, organizationId, isActive: true },
        });
        if (!employee)
            throw new common_1.NotFoundException('Employee not found');
        const punchedAt = new Date(`${payload.date}T${payload.time}:00+06:00`);
        if (Number.isNaN(punchedAt.getTime())) {
            throw new common_1.BadRequestException('Invalid date/time');
        }
        const existing = await this.prisma.attendancePunch.findFirst({
            where: {
                organizationId,
                serialNumber: 'MANUAL',
                devicePin: employee.devicePin,
                punchedAt,
                deletedAt: null,
            },
            include: {
                device: { select: { name: true, locationName: true } },
                employee: { select: { name: true } },
            },
        });
        if (existing) {
            return {
                id: existing.id,
                serialNumber: existing.serialNumber,
                devicePin: existing.devicePin,
                deviceId: existing.deviceId,
                deviceName: existing.device?.name ?? 'Manual',
                locationName: existing.device?.locationName ?? null,
                employeeId: existing.employeeId,
                employeeName: existing.employee?.name ?? employee.name,
                punchedAt: existing.punchedAt.toISOString(),
                statusCode: existing.statusCode,
                verifyType: existing.verifyType,
                createdAt: existing.createdAt.toISOString(),
            };
        }
        return this.createManualPunch(organizationId, actorUserId, payload);
    }
    mapCorrectionRequest(row) {
        const status = row.status === 'pending_manager' ||
            row.status === 'approved' ||
            row.status === 'rejected' ||
            row.status === 'cancelled'
            ? row.status
            : 'pending';
        return {
            id: row.id,
            employeeId: row.employeeId,
            employeeName: row.employee.name,
            devicePin: row.employee.devicePin,
            requestedByUserId: row.requestedByUserId,
            date: row.date,
            checkInTime: row.checkInTime,
            checkOutTime: row.checkOutTime,
            reason: row.reason,
            status,
            reviewNote: row.reviewNote,
            reviewedByUserId: row.reviewedByUserId,
            reviewedAt: row.reviewedAt?.toISOString() ?? null,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async createCorrectionRequest(organizationId, userId, payload) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
            select: {
                id: true,
                name: true,
                managerUserId: true,
            },
        });
        if (!employee) {
            throw new common_1.BadRequestException('Your CRM login is not linked to an attendance employee');
        }
        const todayBd = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (payload.date > todayBd) {
            throw new common_1.BadRequestException('Cannot request correction for a future date');
        }
        const pending = await this.prisma.attendanceCorrectionRequest.findFirst({
            where: {
                organizationId,
                employeeId: employee.id,
                date: payload.date,
                status: { in: ['pending_manager', 'pending'] },
            },
        });
        if (pending) {
            throw new common_1.ConflictException('A pending correction request already exists for this date');
        }
        const managerUserId = await this.resolveAttendanceManagerUserId(organizationId, employee.managerUserId, userId);
        const initialStatus = managerUserId ? 'pending_manager' : 'pending';
        const row = await this.prisma.attendanceCorrectionRequest.create({
            data: {
                organizationId,
                employeeId: employee.id,
                requestedByUserId: userId,
                date: payload.date,
                checkInTime: payload.checkInTime?.trim() || null,
                checkOutTime: payload.checkOutTime?.trim() || null,
                reason: payload.reason.trim(),
                status: initialStatus,
            },
            include: { employee: { select: { name: true, devicePin: true } } },
        });
        if (initialStatus === 'pending_manager' && managerUserId) {
            await this.notifications
                .create({
                organizationId,
                userId: managerUserId,
                type: 'attendance_alert',
                title: `Correction needs your approval — ${row.employee.name}`,
                body: `${row.date}: ${row.reason.slice(0, 120)}`,
                href: '/dashboard/hr/corrections',
            })
                .catch(() => undefined);
        }
        else {
            this.notifications.notifySafe({
                organizationId,
                type: 'attendance_alert',
                title: `Correction request — ${row.employee.name}`,
                body: `${row.date}: ${row.reason.slice(0, 120)}`,
                href: '/dashboard/hr/corrections',
                excludeUserId: userId,
            });
        }
        return this.mapCorrectionRequest(row);
    }
    async updateMyCorrectionRequest(organizationId, userId, requestId, payload) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee) {
            throw new common_1.BadRequestException('Your CRM login is not linked to an attendance employee');
        }
        const current = await this.prisma.attendanceCorrectionRequest.findFirst({
            where: { id: requestId, organizationId, employeeId: employee.id },
            include: { employee: { select: { name: true, devicePin: true } } },
        });
        if (!current)
            throw new common_1.NotFoundException('Correction request not found');
        if (current.status !== 'pending' &&
            current.status !== 'pending_manager') {
            throw new common_1.BadRequestException('Only pending requests can be edited');
        }
        const todayBd = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (payload.date > todayBd) {
            throw new common_1.BadRequestException('Cannot request correction for a future date');
        }
        const clash = await this.prisma.attendanceCorrectionRequest.findFirst({
            where: {
                organizationId,
                employeeId: employee.id,
                date: payload.date,
                status: { in: ['pending_manager', 'pending'] },
                id: { not: current.id },
            },
        });
        if (clash) {
            throw new common_1.ConflictException('A pending correction request already exists for this date');
        }
        const row = await this.prisma.attendanceCorrectionRequest.update({
            where: { id: current.id },
            data: {
                date: payload.date,
                checkInTime: payload.checkInTime?.trim() || null,
                checkOutTime: payload.checkOutTime?.trim() || null,
                reason: payload.reason.trim(),
            },
            include: { employee: { select: { name: true, devicePin: true } } },
        });
        return this.mapCorrectionRequest(row);
    }
    async cancelMyCorrectionRequest(organizationId, userId, requestId) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee) {
            throw new common_1.BadRequestException('Your CRM login is not linked to an attendance employee');
        }
        const current = await this.prisma.attendanceCorrectionRequest.findFirst({
            where: { id: requestId, organizationId, employeeId: employee.id },
            include: { employee: { select: { name: true, devicePin: true } } },
        });
        if (!current)
            throw new common_1.NotFoundException('Correction request not found');
        if (current.status !== 'pending' &&
            current.status !== 'pending_manager') {
            throw new common_1.BadRequestException('Only pending requests can be withdrawn');
        }
        const row = await this.prisma.attendanceCorrectionRequest.update({
            where: { id: current.id },
            data: { status: 'cancelled' },
            include: { employee: { select: { name: true, devicePin: true } } },
        });
        return this.mapCorrectionRequest(row);
    }
    async pendingCorrectionCount(organizationId, actorUserId) {
        if (!actorUserId) {
            return this.prisma.attendanceCorrectionRequest.count({
                where: { organizationId, status: 'pending' },
            });
        }
        const canManage = await this.actorCanManageAttendance(actorUserId);
        const managerPending = this.prisma.attendanceCorrectionRequest.count({
            where: {
                organizationId,
                status: 'pending_manager',
                employee: { managerUserId: actorUserId },
            },
        });
        if (!canManage)
            return managerPending;
        const [asManager, asHr] = await Promise.all([
            managerPending,
            this.prisma.attendanceCorrectionRequest.count({
                where: { organizationId, status: 'pending' },
            }),
        ]);
        return asManager + asHr;
    }
    /** Compact inbox for dashboard — actionable items only, oldest first. */
    async getCorrectionQueue(organizationId, actorUserId) {
        const include = { employee: { select: { name: true, devicePin: true } } };
        const canManage = actorUserId
            ? await this.actorCanManageAttendance(actorUserId)
            : true;
        const managerWhere = actorUserId
            ? {
                organizationId,
                status: 'pending_manager',
                employee: { managerUserId: actorUserId },
            }
            : null;
        const hrWhere = { organizationId, status: 'pending' };
        const listWhere = canManage && managerWhere
            ? { OR: [managerWhere, hrWhere] }
            : managerWhere
                ? managerWhere
                : hrWhere;
        const [pendingCount, rows] = await Promise.all([
            this.pendingCorrectionCount(organizationId, actorUserId),
            this.prisma.attendanceCorrectionRequest.findMany({
                where: listWhere,
                include,
                orderBy: { createdAt: 'asc' },
                take: 6,
            }),
        ]);
        return {
            pendingCount,
            items: rows.map((row) => {
                const mapped = this.mapCorrectionRequest(row);
                return {
                    id: mapped.id,
                    employeeName: mapped.employeeName,
                    date: mapped.date,
                    checkInTime: mapped.checkInTime,
                    checkOutTime: mapped.checkOutTime,
                    createdAt: mapped.createdAt,
                };
            }),
        };
    }
    async listMyCorrectionRequests(organizationId, userId) {
        const employee = await this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
        if (!employee)
            return [];
        const rows = await this.prisma.attendanceCorrectionRequest.findMany({
            where: { organizationId, employeeId: employee.id },
            include: { employee: { select: { name: true, devicePin: true } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return rows.map((row) => this.mapCorrectionRequest(row));
    }
    async listCorrectionRequests(organizationId, options) {
        const page = Math.max(1, options.page ?? 1);
        const pageSize = Math.min(200, Math.max(1, options.pageSize ?? 25));
        const skip = (page - 1) * pageSize;
        const status = options.status?.trim();
        const include = { employee: { select: { name: true, devicePin: true } } };
        const dateFilter = { date: { gte: options.from, lte: options.to } };
        const canManage = options.actorUserId
            ? await this.actorCanManageAttendance(options.actorUserId)
            : true;
        const managerScope = options.actorUserId &&
            (!canManage || status === 'pending_manager')
            ? { employee: { managerUserId: options.actorUserId } }
            : {};
        if (status) {
            const where = {
                organizationId,
                status,
                ...dateFilter,
                ...managerScope,
            };
            const [total, rows] = await Promise.all([
                this.prisma.attendanceCorrectionRequest.count({ where }),
                this.prisma.attendanceCorrectionRequest.findMany({
                    where,
                    include,
                    orderBy: { createdAt: 'desc' },
                    skip,
                    take: pageSize,
                }),
            ]);
            return {
                items: rows.map((row) => this.mapCorrectionRequest(row)),
                total,
                page,
                pageSize,
            };
        }
        // Actionable first (manager + HR queues), then reviewed — newest first.
        const actionableWhere = canManage
            ? options.actorUserId
                ? {
                    organizationId,
                    ...dateFilter,
                    OR: [
                        {
                            status: 'pending_manager',
                            employee: { managerUserId: options.actorUserId },
                        },
                        { status: 'pending' },
                    ],
                }
                : {
                    organizationId,
                    status: { in: ['pending_manager', 'pending'] },
                    ...dateFilter,
                }
            : {
                organizationId,
                status: 'pending_manager',
                ...dateFilter,
                employee: { managerUserId: options.actorUserId },
            };
        const reviewedWhere = {
            organizationId,
            status: { notIn: ['pending_manager', 'pending'] },
            ...dateFilter,
            ...(canManage
                ? {}
                : { employee: { managerUserId: options.actorUserId } }),
        };
        const [pendingCount, reviewedCount] = await Promise.all([
            this.prisma.attendanceCorrectionRequest.count({
                where: actionableWhere,
            }),
            this.prisma.attendanceCorrectionRequest.count({ where: reviewedWhere }),
        ]);
        const total = pendingCount + reviewedCount;
        const items = [];
        if (skip < pendingCount) {
            const pendingTake = Math.min(pageSize, pendingCount - skip);
            const pendingRows = await this.prisma.attendanceCorrectionRequest.findMany({
                where: actionableWhere,
                include,
                orderBy: { createdAt: 'desc' },
                skip,
                take: pendingTake,
            });
            items.push(...pendingRows.map((row) => this.mapCorrectionRequest(row)));
            const remaining = pageSize - items.length;
            if (remaining > 0) {
                const reviewedRows = await this.prisma.attendanceCorrectionRequest.findMany({
                    where: reviewedWhere,
                    include,
                    orderBy: { createdAt: 'desc' },
                    skip: 0,
                    take: remaining,
                });
                items.push(...reviewedRows.map((row) => this.mapCorrectionRequest(row)));
            }
        }
        else {
            const reviewedSkip = skip - pendingCount;
            const reviewedRows = await this.prisma.attendanceCorrectionRequest.findMany({
                where: reviewedWhere,
                include,
                orderBy: { createdAt: 'desc' },
                skip: reviewedSkip,
                take: pageSize,
            });
            items.push(...reviewedRows.map((row) => this.mapCorrectionRequest(row)));
        }
        return { items, total, page, pageSize };
    }
    async reviewCorrectionRequest(organizationId, requestId, reviewerUserId, decision, payload = {}) {
        const current = await this.prisma.attendanceCorrectionRequest.findFirst({
            where: { id: requestId, organizationId },
            include: {
                employee: {
                    select: {
                        name: true,
                        devicePin: true,
                        managerUserId: true,
                        userId: true,
                    },
                },
            },
        });
        if (!current)
            throw new common_1.NotFoundException('Correction request not found');
        if (current.status !== 'pending' &&
            current.status !== 'pending_manager') {
            throw new common_1.BadRequestException('Only pending requests can be reviewed');
        }
        const canManage = await this.actorCanManageAttendance(reviewerUserId);
        const activeManagerId = await this.resolveAttendanceManagerUserId(organizationId, current.employee.managerUserId);
        const isLineManager = Boolean(activeManagerId) && activeManagerId === reviewerUserId;
        if (current.status === 'pending_manager') {
            if (!activeManagerId) {
                if (!canManage) {
                    throw new common_1.BadRequestException('Only HR can review this request (no active line manager)');
                }
                if (decision === 'rejected') {
                    return this.finalizeCorrectionReview(organizationId, current, reviewerUserId, 'rejected', payload);
                }
                return this.finalizeCorrectionReview(organizationId, current, reviewerUserId, 'approved', payload);
            }
            if (!isLineManager) {
                throw new common_1.BadRequestException('Waiting for the line manager — HR sees this after they approve or reject');
            }
            if (decision === 'rejected') {
                return this.finalizeCorrectionReview(organizationId, current, reviewerUserId, 'rejected', payload);
            }
            const row = await this.prisma.attendanceCorrectionRequest.update({
                where: { id: current.id },
                data: {
                    status: 'pending',
                    reviewNote: payload.reviewNote?.trim() || null,
                    reviewedByUserId: reviewerUserId,
                    reviewedAt: new Date(),
                },
                include: { employee: { select: { name: true, devicePin: true } } },
            });
            this.notifications.notifySafe({
                organizationId,
                type: 'attendance_alert',
                title: `Correction awaiting HR — ${current.employee.name}`,
                body: `${current.date}: ${current.reason.slice(0, 120)}`,
                href: '/dashboard/hr/corrections',
                excludeUserId: reviewerUserId,
            });
            void this.notifications
                .create({
                organizationId,
                userId: current.requestedByUserId,
                type: 'system',
                title: 'Correction sent to HR',
                body: `Your line manager approved the correction for ${current.date}. HR will finish it.`,
                href: '/dashboard/hr/my-attendance',
            })
                .catch(() => undefined);
            return this.mapCorrectionRequest(row);
        }
        if (!canManage) {
            throw new common_1.BadRequestException('Only HR can final-approve corrections');
        }
        return this.finalizeCorrectionReview(organizationId, current, reviewerUserId, decision, payload);
    }
    async finalizeCorrectionReview(organizationId, current, reviewerUserId, decision, payload = {}) {
        const createdPunchIds = [];
        if (decision === 'approved') {
            try {
                if (current.checkInTime) {
                    const punch = await this.createManualPunchIfAbsent(organizationId, reviewerUserId, {
                        employeeId: current.employeeId,
                        date: current.date,
                        time: current.checkInTime,
                        note: `Approved correction: ${current.reason}`,
                    });
                    if (punch)
                        createdPunchIds.push(punch.id);
                }
                if (current.checkOutTime) {
                    const punch = await this.createManualPunchIfAbsent(organizationId, reviewerUserId, {
                        employeeId: current.employeeId,
                        date: current.date,
                        time: current.checkOutTime,
                        note: `Approved correction: ${current.reason}`,
                    });
                    if (punch)
                        createdPunchIds.push(punch.id);
                }
            }
            catch (err) {
                for (const punchId of createdPunchIds) {
                    await this.prisma.attendancePunch
                        .update({
                        where: { id: punchId },
                        data: {
                            deletedAt: new Date(),
                            deletedByUserId: reviewerUserId,
                            rawLine: 'manual|rollback:approve_failed',
                        },
                    })
                        .catch(() => undefined);
                }
                throw err instanceof common_1.BadRequestException ||
                    err instanceof common_1.ConflictException
                    ? err
                    : new common_1.BadRequestException(err instanceof Error
                        ? err.message
                        : 'Could not apply correction punches');
            }
        }
        const row = await this.prisma.attendanceCorrectionRequest.update({
            where: { id: current.id },
            data: {
                status: decision,
                reviewNote: payload.reviewNote?.trim() || null,
                reviewedByUserId: reviewerUserId,
                reviewedAt: new Date(),
            },
            include: { employee: { select: { name: true, devicePin: true } } },
        });
        void this.notifications
            .create({
            organizationId,
            userId: current.requestedByUserId,
            type: 'system',
            title: decision === 'approved'
                ? 'Attendance correction approved'
                : 'Attendance correction rejected',
            body: decision === 'approved'
                ? `Your request for ${current.date} was approved.`
                : `Your request for ${current.date} was rejected${payload.reviewNote?.trim()
                    ? `: ${payload.reviewNote.trim().slice(0, 120)}`
                    : '.'}`,
            href: '/dashboard/hr/my-attendance',
        })
            .catch(() => undefined);
        return this.mapCorrectionRequest(row);
    }
    mapLateConsideration(row) {
        const status = row.status === 'pending_manager' ||
            row.status === 'approved' ||
            row.status === 'rejected'
            ? row.status
            : 'pending';
        return {
            id: row.id,
            employeeId: row.employeeId,
            employeeName: row.employee.name,
            devicePin: row.employee.devicePin,
            department: row.employee.department,
            date: row.date,
            remark: row.remark,
            status,
            createdByUserId: row.createdByUserId,
            reviewedByUserId: row.reviewedByUserId,
            reviewedAt: row.reviewedAt?.toISOString() ?? null,
            reviewNote: row.reviewNote,
            attachmentNames: row.attachmentNames ?? [],
            attachmentUrls: row.attachmentUrls ?? [],
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    uploadLateConsiderationAttachment(organizationId, file) {
        return this.storage.uploadAttendanceAttachment(organizationId, file);
    }
    async listLateConsiderations(organizationId, options) {
        const from = options.from.trim();
        const to = options.to.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
        const page = Math.max(1, options.page ?? 1);
        const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 10));
        const canManage = options.actorUserId
            ? await this.actorCanManageAttendance(options.actorUserId)
            : true;
        const managerScope = options.actorUserId &&
            (!canManage || options.status === 'pending_manager')
            ? { employee: { managerUserId: options.actorUserId } }
            : {};
        const where = {
            organizationId,
            date: { gte: from, lte: to },
            ...(options.employeeId ? { employeeId: options.employeeId } : {}),
            ...(options.status ? { status: options.status } : {}),
            ...managerScope,
        };
        const [total, rows] = await this.prisma.$transaction([
            this.prisma.attendanceLateConsideration.count({ where }),
            this.prisma.attendanceLateConsideration.findMany({
                where,
                include: {
                    employee: {
                        select: { name: true, devicePin: true, department: true },
                    },
                },
                orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => this.mapLateConsideration(row)),
            total,
            page,
            pageSize,
        };
    }
    async createLateConsideration(organizationId, userId, payload) {
        const employeeId = payload.employeeId.trim();
        const date = payload.date.trim();
        const remark = payload.remark.trim();
        let status = payload.status ?? 'approved';
        const attachmentNames = (payload.attachmentNames ?? [])
            .map((n) => n.trim())
            .filter(Boolean)
            .slice(0, 5);
        const attachmentUrls = (payload.attachmentUrls ?? [])
            .map((u) => u.trim())
            .filter(Boolean)
            .slice(0, 5);
        if (attachmentNames.length !== attachmentUrls.length) {
            throw new common_1.BadRequestException('attachmentNames and attachmentUrls must match');
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            throw new common_1.BadRequestException('date must be YYYY-MM-DD');
        }
        if (remark.length < 3) {
            throw new common_1.BadRequestException('Add a short remark (why late was considered)');
        }
        const emp = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId },
            select: { id: true, managerUserId: true, userId: true },
        });
        if (!emp)
            throw new common_1.NotFoundException('Employee not found');
        let managerUserId = null;
        if (payload.routeViaManager &&
            (status === 'pending' || status === 'pending_manager')) {
            managerUserId = await this.resolveAttendanceManagerUserId(organizationId, emp.managerUserId, userId);
            status = managerUserId ? 'pending_manager' : 'pending';
        }
        const daily = await this.listDaily(organizationId, {
            from: date,
            to: date,
            employeeId,
        });
        const rows = Array.isArray(daily) ? daily : daily.items;
        const day = rows[0];
        if (!day?.isLate) {
            throw new common_1.BadRequestException('That day is not marked late — only late days can be considered');
        }
        if (day.lateConsidered) {
            throw new common_1.ConflictException('This late day is already considered');
        }
        const existing = await this.prisma.attendanceLateConsideration.findFirst({
            where: { organizationId, employeeId, date },
        });
        if (existing?.status === 'approved') {
            throw new common_1.ConflictException('This late day is already considered');
        }
        if ((existing?.status === 'pending' ||
            existing?.status === 'pending_manager') &&
            (status === 'pending' || status === 'pending_manager')) {
            throw new common_1.ConflictException('A late-consider request is already pending');
        }
        try {
            const row = existing
                ? await this.prisma.attendanceLateConsideration.update({
                    where: { id: existing.id },
                    data: {
                        remark,
                        status,
                        createdByUserId: userId,
                        reviewedByUserId: status === 'approved' ? userId : null,
                        reviewedAt: status === 'approved' ? new Date() : null,
                        reviewNote: null,
                        attachmentNames,
                        attachmentUrls,
                    },
                    include: {
                        employee: {
                            select: { name: true, devicePin: true, department: true },
                        },
                    },
                })
                : await this.prisma.attendanceLateConsideration.create({
                    data: {
                        organizationId,
                        employeeId,
                        date,
                        remark,
                        status,
                        createdByUserId: userId,
                        reviewedByUserId: status === 'approved' ? userId : null,
                        reviewedAt: status === 'approved' ? new Date() : null,
                        attachmentNames,
                        attachmentUrls,
                    },
                    include: {
                        employee: {
                            select: { name: true, devicePin: true, department: true },
                        },
                    },
                });
            if (status === 'pending_manager' && managerUserId) {
                await this.notifications
                    .create({
                    organizationId,
                    userId: managerUserId,
                    type: 'attendance_alert',
                    title: `Late consider needs your approval — ${row.employee.name}`,
                    body: `${row.date}: ${row.remark.slice(0, 120)}`,
                    href: '/dashboard/hr/leave?tab=late',
                })
                    .catch(() => undefined);
            }
            else if (status === 'pending') {
                this.notifications.notifySafe({
                    organizationId,
                    type: 'attendance_alert',
                    title: `Late consider request — ${row.employee.name}`,
                    body: `${row.date}: ${row.remark.slice(0, 120)}`,
                    href: '/dashboard/hr/leave?tab=late',
                    excludeUserId: userId,
                });
            }
            return this.mapLateConsideration(row);
        }
        catch {
            throw new common_1.ConflictException('This late day is already considered');
        }
    }
    async requireLinkedEmployee(organizationId, userId) {
        const me = await this.getEmployeeByUserId(organizationId, userId);
        if (!me) {
            throw new common_1.NotFoundException('Your login is not linked to an attendance employee');
        }
        return me;
    }
    async createMyLateConsideration(organizationId, userId, payload) {
        const me = await this.requireLinkedEmployee(organizationId, userId);
        return this.createLateConsideration(organizationId, userId, {
            employeeId: me.id,
            date: payload.date,
            remark: payload.remark,
            attachmentNames: payload.attachmentNames,
            attachmentUrls: payload.attachmentUrls,
            status: 'pending',
            routeViaManager: true,
        });
    }
    async listMyLateConsiderations(organizationId, userId, options) {
        const me = await this.requireLinkedEmployee(organizationId, userId);
        const from = options?.from?.trim();
        const to = options?.to?.trim();
        const rows = await this.prisma.attendanceLateConsideration.findMany({
            where: {
                organizationId,
                employeeId: me.id,
                ...(from && to ? { date: { gte: from, lte: to } } : {}),
            },
            include: {
                employee: {
                    select: { name: true, devicePin: true, department: true },
                },
            },
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
            take: 60,
        });
        return rows.map((row) => this.mapLateConsideration(row));
    }
    async cancelMyLateConsideration(organizationId, userId, id) {
        const me = await this.requireLinkedEmployee(organizationId, userId);
        const existing = await this.prisma.attendanceLateConsideration.findFirst({
            where: { id, organizationId, employeeId: me.id },
        });
        if (!existing)
            throw new common_1.NotFoundException('Request not found');
        if (existing.status !== 'pending' &&
            existing.status !== 'pending_manager') {
            throw new common_1.ConflictException('Only pending requests can be withdrawn');
        }
        await this.prisma.attendanceLateConsideration.delete({ where: { id } });
        return { deleted: true, id };
    }
    async approveLateConsideration(organizationId, userId, id, payload) {
        const existing = await this.prisma.attendanceLateConsideration.findFirst({
            where: { id, organizationId },
            include: {
                employee: {
                    select: {
                        name: true,
                        devicePin: true,
                        department: true,
                        managerUserId: true,
                    },
                },
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Late consideration not found');
        if (existing.status === 'approved') {
            throw new common_1.ConflictException('Already approved');
        }
        if (existing.status === 'rejected') {
            throw new common_1.ConflictException('Already rejected');
        }
        const canManage = await this.actorCanManageAttendance(userId);
        const activeManagerId = await this.resolveAttendanceManagerUserId(organizationId, existing.employee.managerUserId);
        const isLineManager = Boolean(activeManagerId) && activeManagerId === userId;
        if (existing.status === 'pending_manager') {
            if (!activeManagerId) {
                if (!canManage) {
                    throw new common_1.BadRequestException('Only HR can review this request (no active line manager)');
                }
            }
            else if (!isLineManager) {
                throw new common_1.BadRequestException('Waiting for the line manager — HR sees this after they approve or reject');
            }
            else {
                const row = await this.prisma.attendanceLateConsideration.update({
                    where: { id },
                    data: {
                        status: 'pending',
                        reviewedByUserId: userId,
                        reviewedAt: new Date(),
                        reviewNote: payload?.reviewNote?.trim() || null,
                    },
                    include: {
                        employee: {
                            select: { name: true, devicePin: true, department: true },
                        },
                    },
                });
                this.notifications.notifySafe({
                    organizationId,
                    type: 'attendance_alert',
                    title: `Late consider awaiting HR — ${existing.employee.name}`,
                    body: `${existing.date}: ${existing.remark.slice(0, 120)}`,
                    href: '/dashboard/hr/leave?tab=late',
                    excludeUserId: userId,
                });
                void this.notifications
                    .create({
                    organizationId,
                    userId: existing.createdByUserId,
                    type: 'system',
                    title: 'Late consider sent to HR',
                    body: `Your line manager approved the late-consider for ${existing.date}. HR will finish it.`,
                    href: '/dashboard/hr/my-attendance',
                })
                    .catch(() => undefined);
                return this.mapLateConsideration(row);
            }
        }
        else if (!canManage) {
            throw new common_1.BadRequestException('Only HR can final-approve late-consider requests');
        }
        const row = await this.prisma.attendanceLateConsideration.update({
            where: { id },
            data: {
                status: 'approved',
                reviewedByUserId: userId,
                reviewedAt: new Date(),
                reviewNote: payload?.reviewNote?.trim() || null,
            },
            include: {
                employee: {
                    select: { name: true, devicePin: true, department: true },
                },
            },
        });
        void this.notifications
            .create({
            organizationId,
            userId: existing.createdByUserId,
            type: 'system',
            title: 'Late consider approved',
            body: `Your late-consider request for ${existing.date} was approved — no salary cut for that day.`,
            href: '/dashboard/hr/my-attendance',
        })
            .catch(() => undefined);
        return this.mapLateConsideration(row);
    }
    async rejectLateConsideration(organizationId, userId, id, payload) {
        const existing = await this.prisma.attendanceLateConsideration.findFirst({
            where: { id, organizationId },
            include: {
                employee: { select: { managerUserId: true } },
            },
        });
        if (!existing)
            throw new common_1.NotFoundException('Late consideration not found');
        if (existing.status === 'rejected') {
            throw new common_1.ConflictException('Already rejected');
        }
        if (existing.status === 'approved') {
            throw new common_1.ConflictException('Revoke the approval instead of rejecting');
        }
        const canManage = await this.actorCanManageAttendance(userId);
        const activeManagerId = await this.resolveAttendanceManagerUserId(organizationId, existing.employee.managerUserId);
        const isLineManager = Boolean(activeManagerId) && activeManagerId === userId;
        if (existing.status === 'pending_manager') {
            if (!activeManagerId) {
                if (!canManage) {
                    throw new common_1.BadRequestException('Only HR can review this request (no active line manager)');
                }
            }
            else if (!isLineManager) {
                throw new common_1.BadRequestException('Waiting for the line manager — HR sees this after they approve or reject');
            }
        }
        else if (!canManage) {
            throw new common_1.BadRequestException('Only HR can reject late-consider requests at this stage');
        }
        const row = await this.prisma.attendanceLateConsideration.update({
            where: { id },
            data: {
                status: 'rejected',
                reviewedByUserId: userId,
                reviewedAt: new Date(),
                reviewNote: payload?.reviewNote?.trim() || null,
            },
            include: {
                employee: {
                    select: { name: true, devicePin: true, department: true },
                },
            },
        });
        const note = payload?.reviewNote?.trim();
        void this.notifications
            .create({
            organizationId,
            userId: existing.createdByUserId,
            type: 'system',
            title: 'Late consider rejected',
            body: `Your late-consider request for ${existing.date} was rejected${note ? `: ${note.slice(0, 120)}` : '.'}`,
            href: '/dashboard/hr/my-attendance',
        })
            .catch(() => undefined);
        return this.mapLateConsideration(row);
    }
    async revokeLateConsideration(organizationId, id) {
        const existing = await this.prisma.attendanceLateConsideration.findFirst({
            where: { id, organizationId },
            select: { id: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Late consideration not found');
        await this.prisma.attendanceLateConsideration.delete({ where: { id } });
        return { deleted: true, id };
    }
    assertYmd(date, label = 'date') {
        const d = date.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
            throw new common_1.BadRequestException(`${label} must be YYYY-MM-DD`);
        }
        return d;
    }
    /** Employees in scope who are employed on `date`. */
    async employeesForBulkScope(organizationId, options) {
        const date = this.assertYmd(options.date);
        const department = options.department?.trim() || undefined;
        const teamId = options.teamId?.trim() || undefined;
        const employeeIds = options.employeeIds
            ?.map((id) => id.trim())
            .filter(Boolean);
        if (employeeIds && employeeIds.length > 500) {
            throw new common_1.BadRequestException('Max 500 employees per bulk action');
        }
        return this.prisma.attendanceEmployee.findMany({
            where: {
                organizationId,
                ...(employeeIds?.length ? { id: { in: employeeIds } } : {}),
                ...(department ? { department } : {}),
                AND: [employedDuringRangeWhere(date, date)],
                ...(teamId
                    ? { user: { is: { teamId } } }
                    : {}),
            },
            select: {
                id: true,
                name: true,
                devicePin: true,
                workStartTime: true,
                workEndTime: true,
            },
            orderBy: { name: 'asc' },
            take: 2000,
        });
    }
    /**
     * HR bulk: approve late-consider for everyone / dept / team / selected members
     * on one date (with shared reason). Only late days that are not already approved.
     */
    async bulkLateConsider(organizationId, userId, payload) {
        const date = this.assertYmd(payload.date);
        const remark = payload.remark.trim();
        if (remark.length < 3) {
            throw new common_1.BadRequestException('Add a short reason (min 3 characters)');
        }
        const todayBd = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (date > todayBd) {
            throw new common_1.BadRequestException('Cannot consider a future date');
        }
        const employees = await this.employeesForBulkScope(organizationId, payload);
        if (!employees.length) {
            return {
                date,
                matched: 0,
                applied: 0,
                skipped: 0,
                skippedReasons: [],
            };
        }
        const daily = await this.listDaily(organizationId, {
            from: date,
            to: date,
            department: payload.department,
            teamId: payload.teamId,
            ...(payload.employeeIds?.length === 1
                ? { employeeId: payload.employeeIds[0] }
                : {}),
        });
        const rows = Array.isArray(daily) ? daily : daily.items;
        const byEmp = new Map(rows.map((r) => [r.employeeId, r]));
        const empSet = new Set(employees.map((e) => e.id));
        let applied = 0;
        let skipped = 0;
        const skippedReasons = [];
        const now = new Date();
        for (const emp of employees) {
            if (!empSet.has(emp.id))
                continue;
            const day = byEmp.get(emp.id);
            if (!day?.isLate) {
                skipped += 1;
                skippedReasons.push({
                    employeeId: emp.id,
                    reason: day ? 'Not late that day' : 'No attendance row',
                });
                continue;
            }
            if (day.lateConsidered) {
                skipped += 1;
                skippedReasons.push({
                    employeeId: emp.id,
                    reason: 'Already considered',
                });
                continue;
            }
            try {
                // Direct upsert — avoid per-employee listDaily inside createLateConsideration.
                await this.prisma.attendanceLateConsideration.upsert({
                    where: {
                        organizationId_employeeId_date: {
                            organizationId,
                            employeeId: emp.id,
                            date,
                        },
                    },
                    create: {
                        organizationId,
                        employeeId: emp.id,
                        date,
                        remark,
                        status: 'approved',
                        createdByUserId: userId,
                        reviewedByUserId: userId,
                        reviewedAt: now,
                    },
                    update: {
                        remark,
                        status: 'approved',
                        reviewedByUserId: userId,
                        reviewedAt: now,
                        reviewNote: null,
                    },
                });
                applied += 1;
            }
            catch (error) {
                skipped += 1;
                skippedReasons.push({
                    employeeId: emp.id,
                    reason: error instanceof Error ? error.message : 'Could not consider',
                });
            }
        }
        return {
            date,
            matched: employees.length,
            applied,
            skipped,
            skippedReasons: skippedReasons.slice(0, 50),
        };
    }
    /**
     * HR bulk: when devices are offline, mark present via MANUAL check-in/out
     * for everyone / dept / team / selected members on one date.
     */
    async bulkMarkPresent(organizationId, userId, payload) {
        const date = this.assertYmd(payload.date);
        const note = payload.note.trim();
        if (note.length < 3) {
            throw new common_1.BadRequestException('Add a short note (min 3 characters)');
        }
        const todayBd = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (date > todayBd) {
            throw new common_1.BadRequestException('Cannot mark a future date present');
        }
        const policy = await this.getPolicy(organizationId);
        const checkInTime = payload.checkInTime?.trim() || policy.workStartTime;
        const checkOutTime = payload.checkOutTime?.trim() || policy.workEndTime;
        const employees = await this.employeesForBulkScope(organizationId, payload);
        if (!employees.length) {
            return {
                date,
                matched: 0,
                applied: 0,
                skipped: 0,
                skippedReasons: [],
            };
        }
        const daily = await this.listDaily(organizationId, {
            from: date,
            to: date,
            department: payload.department,
            teamId: payload.teamId,
            ...(payload.employeeIds?.length === 1
                ? { employeeId: payload.employeeIds[0] }
                : {}),
        });
        const rows = Array.isArray(daily) ? daily : daily.items;
        const byEmp = new Map(rows.map((r) => [r.employeeId, r]));
        let applied = 0;
        let skipped = 0;
        const skippedReasons = [];
        const bulkNote = `device-off|${note}`.slice(0, 300);
        for (const emp of employees) {
            const day = byEmp.get(emp.id);
            if (day?.status === 'present' && day.checkInAt) {
                skipped += 1;
                skippedReasons.push({
                    employeeId: emp.id,
                    reason: 'Already present',
                });
                continue;
            }
            if (day?.status === 'leave') {
                skipped += 1;
                skippedReasons.push({
                    employeeId: emp.id,
                    reason: 'On leave',
                });
                continue;
            }
            if (day?.status === 'weekend' || day?.status === 'holiday') {
                skipped += 1;
                skippedReasons.push({
                    employeeId: emp.id,
                    reason: 'Off day / holiday',
                });
                continue;
            }
            if (day?.status === 'not_employed') {
                skipped += 1;
                skippedReasons.push({
                    employeeId: emp.id,
                    reason: 'Not employed that day',
                });
                continue;
            }
            const inTime = emp.workStartTime?.trim() || checkInTime;
            const outTime = emp.workEndTime?.trim() || checkOutTime;
            try {
                await this.createManualPunchIfAbsent(organizationId, userId, {
                    employeeId: emp.id,
                    date,
                    time: inTime,
                    note: bulkNote,
                });
                if (outTime && outTime !== inTime) {
                    await this.createManualPunchIfAbsent(organizationId, userId, {
                        employeeId: emp.id,
                        date,
                        time: outTime,
                        note: bulkNote,
                    });
                }
                applied += 1;
            }
            catch (error) {
                skipped += 1;
                skippedReasons.push({
                    employeeId: emp.id,
                    reason: error instanceof Error ? error.message : 'Could not mark present',
                });
            }
        }
        return {
            date,
            matched: employees.length,
            applied,
            skipped,
            skippedReasons: skippedReasons.slice(0, 50),
        };
    }
    async loadLateConsiderationMap(organizationId, from, to, employeeIds) {
        const rows = await this.prisma.attendanceLateConsideration.findMany({
            where: {
                organizationId,
                status: 'approved',
                date: { gte: from, lte: to },
                ...(employeeIds?.length ? { employeeId: { in: employeeIds } } : {}),
            },
            select: { id: true, employeeId: true, date: true, remark: true },
        });
        const map = new Map();
        for (const row of rows) {
            map.set(`${row.employeeId}:${row.date}`, {
                id: row.id,
                remark: row.remark,
            });
        }
        return map;
    }
    applyLateConsiderations(rows, map) {
        if (!map.size) {
            return rows.map((row) => ({
                ...row,
                lateConsidered: false,
                lateConsiderationRemark: null,
                lateConsiderationId: null,
            }));
        }
        return rows.map((row) => {
            const hit = map.get(`${row.employeeId}:${row.date}`);
            if (!hit || !row.isLate) {
                return {
                    ...row,
                    lateConsidered: false,
                    lateConsiderationRemark: null,
                    lateConsiderationId: null,
                };
            }
            return {
                ...row,
                lateConsidered: true,
                lateConsiderationRemark: hit.remark,
                lateConsiderationId: hit.id,
            };
        });
    }
    mapPolicy(row) {
        return {
            workStartTime: row.workStartTime,
            workEndTime: row.workEndTime,
            lateGraceMinutes: row.lateGraceMinutes,
            earlyLeaveGraceMinutes: row.earlyLeaveGraceMinutes,
            weekendDays: row.weekendDays,
            timezone: attendance_daily_util_1.ATTENDANCE_TIMEZONE,
            updatedAt: row.updatedAt?.toISOString(),
        };
    }
    async getPolicy(organizationId) {
        const row = await this.prisma.attendancePolicy.findUnique({
            where: { organizationId },
        });
        if (!row)
            return { ...attendance_daily_util_1.FALLBACK_ATTENDANCE_POLICY, timezone: attendance_daily_util_1.ATTENDANCE_TIMEZONE };
        return this.mapPolicy(row);
    }
    async upsertPolicy(organizationId, payload) {
        const current = await this.getPolicy(organizationId);
        const next = {
            workStartTime: payload.workStartTime ?? current.workStartTime,
            workEndTime: payload.workEndTime ?? current.workEndTime,
            lateGraceMinutes: payload.lateGraceMinutes ?? current.lateGraceMinutes,
            earlyLeaveGraceMinutes: payload.earlyLeaveGraceMinutes ?? current.earlyLeaveGraceMinutes,
            weekendDays: payload.weekendDays ?? current.weekendDays,
            timezone: attendance_daily_util_1.ATTENDANCE_TIMEZONE,
        };
        if (parseHm(next.workStartTime) >= parseHm(next.workEndTime)) {
            throw new common_1.BadRequestException('Work end time must be after start time');
        }
        const row = await this.prisma.attendancePolicy.upsert({
            where: { organizationId },
            create: { organizationId, ...next },
            update: next,
        });
        return this.mapPolicy(row);
    }
    async getEmployeeByUserId(organizationId, userId) {
        return this.prisma.attendanceEmployee.findFirst({
            where: { organizationId, userId, isActive: true },
        });
    }
    async listDaily(organizationId, options) {
        const from = options.from.trim();
        const to = options.to.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
        if (attendanceRangeDays(from, to) > types_1.ATTENDANCE_MAX_RANGE_DAYS) {
            throw new common_1.BadRequestException(`Pick a range of up to ${types_1.ATTENDANCE_MAX_RANGE_DAYS} days.`);
        }
        const policy = await this.getPolicy(organizationId);
        // Include future dates so approved leave / holidays project correctly.
        // Do not invent future "absent" rows (those stay clamped to today via filter below).
        const todayBd = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const effectiveFrom = from;
        const effectiveTo = to;
        const teamIds = [
            ...new Set([options.teamId, ...(options.teamIds ?? [])]
                .map((value) => value?.trim())
                .filter((value) => Boolean(value))),
        ];
        const customRoleId = options.customRoleId?.trim() || undefined;
        const departments = [
            ...new Set([options.department, ...(options.departments ?? [])]
                .map((value) => value?.trim())
                .filter((value) => Boolean(value))),
        ];
        const q = options.q?.trim();
        const statusFilter = options.status?.trim() || 'all';
        // Paginated shape only for table callers; summary/alerts/payroll keep arrays.
        const paginate = options.page != null ||
            options.pageSize != null ||
            Boolean(q) ||
            statusFilter !== 'all';
        const page = Math.max(1, options.page ?? 1);
        const pageSize = Math.min(500, Math.max(1, options.pageSize ?? 31));
        const employeeWhere = {
            organizationId,
            ...(options.employeeId
                ? { id: options.employeeId }
                : options.employeeIds
                    ? { id: { in: options.employeeIds } }
                    : {}),
            ...(departments.length === 1
                ? { department: departments[0] }
                : departments.length > 1
                    ? { department: { in: departments } }
                    : {}),
            AND: [
                employedDuringRangeWhere(effectiveFrom, effectiveTo),
                // Search is applied before rows are computed so large orgs stay cheap.
                ...(q
                    ? [
                        {
                            OR: [
                                { name: { contains: q, mode: 'insensitive' } },
                                {
                                    devicePin: { contains: q, mode: 'insensitive' },
                                },
                                {
                                    department: { contains: q, mode: 'insensitive' },
                                },
                            ],
                        },
                    ]
                    : []),
            ],
            ...(teamIds.length || customRoleId
                ? {
                    user: {
                        is: {
                            ...(teamIds.length === 1
                                ? { teamId: teamIds[0] }
                                : teamIds.length > 1
                                    ? { teamId: { in: teamIds } }
                                    : {}),
                            ...(customRoleId ? { customRoleId } : {}),
                        },
                    },
                }
                : {}),
        };
        const dates = (0, attendance_daily_util_1.eachDateInclusive)(effectiveFrom, effectiveTo);
        const singleDay = effectiveFrom === effectiveTo;
        /**
         * Day board: one row per employee. Page employees first so we do not build
         * every row just to slice 25. Status filters still need the full build.
         */
        const pageEmployeesFirst = paginate && singleDay && statusFilter === 'all' && !options.employeeId;
        let employees = await this.prisma.attendanceEmployee.findMany({
            where: employeeWhere,
            orderBy: { name: 'asc' },
            ...(pageEmployeesFirst
                ? { skip: (page - 1) * pageSize, take: pageSize }
                : {}),
        });
        const employeeTotal = pageEmployeesFirst
            ? await this.prisma.attendanceEmployee.count({ where: employeeWhere })
            : employees.length;
        if (!employees.length || options.employeeIds?.length === 0) {
            return paginate
                ? { items: [], total: pageEmployeesFirst ? employeeTotal : 0, page, pageSize }
                : [];
        }
        const rangeStart = new Date(`${effectiveFrom}T00:00:00.000Z`);
        // Pad +2 days so overnight checkouts (next BD morning) are included.
        const rangeEnd = new Date(`${effectiveTo}T23:59:59.999Z`);
        rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 2);
        const punches = await this.prisma.attendancePunch.findMany({
            where: {
                organizationId,
                deletedAt: null,
                punchedAt: { gte: rangeStart, lte: rangeEnd },
                ...(options.employeeId
                    ? { employeeId: options.employeeId }
                    : {
                        OR: [
                            { employeeId: { in: employees.map((e) => e.id) } },
                            { devicePin: { in: employees.map((e) => e.devicePin) } },
                        ],
                    }),
            },
            orderBy: { punchedAt: 'asc' },
        });
        // Index once — avoid O(employees × punches) filter inside the loop.
        const punchesByEmployeeId = new Map();
        const punchesByPin = new Map();
        for (const punch of punches) {
            if (punch.employeeId) {
                const bucket = punchesByEmployeeId.get(punch.employeeId);
                if (bucket)
                    bucket.push(punch.punchedAt);
                else
                    punchesByEmployeeId.set(punch.employeeId, [punch.punchedAt]);
            }
            else {
                const bucket = punchesByPin.get(punch.devicePin);
                if (bucket)
                    bucket.push(punch.punchedAt);
                else
                    punchesByPin.set(punch.devicePin, [punch.punchedAt]);
            }
        }
        const rows = [];
        const rosterFrom = (0, attendance_daily_util_1.addDaysYmd)(effectiveFrom, -1);
        const [off, rosterMap] = await Promise.all([
            this.leave.getAttendanceOffDays(organizationId, effectiveFrom, effectiveTo),
            this.roster.getEffectiveScheduleMap(organizationId, rosterFrom, effectiveTo, employees.map((e) => e.id)),
        ]);
        for (const emp of employees) {
            const byId = punchesByEmployeeId.get(emp.id);
            const byPin = punchesByPin.get(emp.devicePin);
            let empPunchPool = [];
            if (byId?.length && byPin?.length) {
                empPunchPool = byId.concat(byPin).sort((a, b) => a.getTime() - b.getTime());
            }
            else if (byId?.length) {
                empPunchPool = byId;
            }
            else if (byPin?.length) {
                empPunchPool = byPin;
            }
            for (const date of dates) {
                const leavePart = off.leaveByEmployee.get(emp.id)?.get(date) ?? null;
                const leaveMeta = off.leaveMetaByEmployee?.get(emp.id)?.get(date) ?? null;
                const rosterDay = rosterMap.get(`${emp.id}:${date}`);
                const prevRoster = rosterMap.get(`${emp.id}:${(0, attendance_daily_util_1.addDaysYmd)(date, -1)}`);
                const empPolicy = {
                    ...policy,
                    workStartTime: rosterDay && !rosterDay.isOff && rosterDay.startTime
                        ? rosterDay.startTime
                        : policy.workStartTime,
                    workEndTime: rosterDay && !rosterDay.isOff && rosterDay.endTime
                        ? rosterDay.endTime
                        : policy.workEndTime,
                    // Per-shift late buffer overrides org policy when the day uses a template.
                    lateGraceMinutes: rosterDay &&
                        !rosterDay.isOff &&
                        rosterDay.bufferMinutes != null
                        ? rosterDay.bufferMinutes
                        : policy.lateGraceMinutes,
                };
                let previousOvernightEndTime = null;
                if (prevRoster &&
                    !prevRoster.isOff &&
                    prevRoster.startTime &&
                    prevRoster.endTime) {
                    if ((0, attendance_daily_util_1.isOvernightHm)(prevRoster.startTime, prevRoster.endTime)) {
                        previousOvernightEndTime = prevRoster.endTime;
                    }
                }
                else {
                    // No roster yesterday — still exclude overnight checkout when policy
                    // hours are overnight.
                    const prevStart = policy.workStartTime;
                    const prevEnd = policy.workEndTime;
                    if ((0, attendance_daily_util_1.isOvernightHm)(prevStart, prevEnd)) {
                        previousOvernightEndTime = prevEnd;
                    }
                }
                const dayPunches = (0, attendance_daily_util_1.selectPunchesForWorkDay)({
                    date,
                    workStartTime: empPolicy.workStartTime,
                    workEndTime: empPolicy.workEndTime,
                    punches: empPunchPool,
                    previousOvernightEndTime,
                });
                const rosteredOnDuty = Boolean(rosterDay &&
                    !rosterDay.isOff &&
                    rosterDay.startTime &&
                    rosterDay.endTime);
                const row = (0, attendance_daily_util_1.applyEmploymentWindow)((0, attendance_daily_util_1.buildDailyRow)({
                    date,
                    employeeId: emp.id,
                    employeeName: emp.name,
                    devicePin: emp.devicePin,
                    department: emp.department,
                    punches: dayPunches,
                    policy: empPolicy,
                    isHoliday: off.holidays.has(date),
                    leaveDayPart: leavePart,
                    leaveMeta,
                    isRosterOff: rosterDay?.isOff === true,
                    rosteredOnDuty,
                    dayClosed: date < todayBd,
                }), emp);
                const todayNotDueYet = date === todayBd &&
                    options.todayPendingAsUpcoming !== false &&
                    !(0, attendance_daily_util_1.isPastAttendanceAlertCutoff)(empPolicy);
                // Future duty days (and today before shift start + grace): keep the row but do not mark absent.
                if ((date > todayBd || todayNotDueYet) && row.status === 'absent') {
                    rows.push({
                        ...row,
                        status: 'upcoming',
                        lateMinutes: 0,
                        earlyLeaveMinutes: 0,
                        overtimeMinutes: 0,
                        isLate: false,
                        isEarlyLeave: false,
                        isOvertime: false,
                        displayStatus: '—',
                    });
                    continue;
                }
                rows.push(row);
            }
        }
        const considerationMap = await this.loadLateConsiderationMap(organizationId, effectiveFrom, effectiveTo, employees.map((e) => e.id));
        const withConsiderations = this.applyLateConsiderations(rows, considerationMap);
        // Status (incl. derived late / early-leave) can only be matched on built rows.
        const filtered = statusFilter === 'all'
            ? withConsiderations
            : withConsiderations.filter((r) => {
                if (statusFilter === 'late')
                    return r.isLate;
                if (statusFilter === 'early_leave')
                    return r.isEarlyLeave;
                if (statusFilter === 'absent') {
                    return r.status === 'absent' || Boolean(r.halfDayAbsent);
                }
                return r.status === statusFilter;
            });
        if (!paginate)
            return filtered;
        const sortBy = options.sortBy === 'name' || options.sortBy === 'employeeId'
            ? options.sortBy
            : 'date';
        const sortDir = options.sortDir === 'asc' || options.sortDir === 'desc'
            ? options.sortDir
            : sortBy === 'date'
                ? 'desc'
                : 'asc';
        const nameSign = sortDir === 'desc' ? -1 : 1;
        const employeeById = new Map(employees.map((emp) => [emp.id, emp]));
        const sorted = filtered.slice().sort((a, b) => {
            const empA = employeeById.get(a.employeeId);
            const empB = employeeById.get(b.employeeId);
            const byId = () => compareEmployeeIds({
                employeeCode: empA?.employeeCode ?? null,
                devicePin: a.devicePin,
                name: a.employeeName,
            }, {
                employeeCode: empB?.employeeCode ?? null,
                devicePin: b.devicePin,
                name: b.employeeName,
            }, sortDir);
            const byName = () => nameSign *
                (a.employeeName.localeCompare(b.employeeName, undefined, {
                    sensitivity: 'base',
                    numeric: true,
                }) ||
                    a.devicePin.localeCompare(b.devicePin, undefined, {
                        numeric: true,
                    }));
            const byDate = () => {
                const dateCmp = a.date.localeCompare(b.date);
                return sortDir === 'asc' ? dateCmp : -dateCmp;
            };
            if (sortBy === 'name') {
                const n = byName();
                return n !== 0 ? n : byDate();
            }
            if (sortBy === 'employeeId') {
                const idCmp = byId();
                return idCmp !== 0 ? idCmp : byDate();
            }
            const d = byDate();
            return d !== 0
                ? d
                : compareEmployeeIds({
                    employeeCode: empA?.employeeCode ?? null,
                    devicePin: a.devicePin,
                    name: a.employeeName,
                }, {
                    employeeCode: empB?.employeeCode ?? null,
                    devicePin: b.devicePin,
                    name: b.employeeName,
                });
        });
        // Already paged at the employee query — one day ⇒ one row per employee.
        if (pageEmployeesFirst) {
            return {
                items: sorted,
                total: employeeTotal,
                page,
                pageSize,
            };
        }
        const start = (page - 1) * pageSize;
        return {
            items: sorted.slice(start, start + pageSize),
            total: sorted.length,
            page,
            pageSize,
        };
    }
    /** One row per employee, one cell per date, for the attendance report sheet. */
    async getAttendanceReport(organizationId, query) {
        const from = query.from.trim();
        const to = query.to.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
        const dayCount = attendanceRangeDays(from, to);
        if (dayCount > types_1.ATTENDANCE_MAX_RANGE_DAYS) {
            throw new common_1.BadRequestException(`Pick a range of up to ${types_1.ATTENDANCE_MAX_RANGE_DAYS} days.`);
        }
        const dates = (0, attendance_daily_util_1.eachDateInclusive)(from, to);
        const paginate = query.page != null || query.pageSize != null;
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(pagination_1.CRM_MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? 20));
        const departments = [
            ...new Set((query.departments ?? [])
                .map((value) => value.trim())
                .filter(Boolean)),
        ];
        const teamIds = [
            ...new Set((query.teamIds ?? []).map((value) => value.trim()).filter(Boolean)),
        ];
        const search = query.q?.trim();
        // Page the employee list first. Building every employee-day and then
        // slicing the sheet is what made a long range slow.
        const matched = await this.prisma.attendanceEmployee.findMany({
            where: {
                organizationId,
                ...(departments.length === 1
                    ? { department: departments[0] }
                    : departments.length > 1
                        ? { department: { in: departments } }
                        : {}),
                AND: [
                    employedDuringRangeWhere(from, to),
                    ...(search
                        ? [
                            {
                                OR: [
                                    { name: { contains: search, mode: 'insensitive' } },
                                    {
                                        employeeCode: {
                                            contains: search,
                                            mode: 'insensitive',
                                        },
                                    },
                                    {
                                        devicePin: { contains: search, mode: 'insensitive' },
                                    },
                                    {
                                        department: {
                                            contains: search,
                                            mode: 'insensitive',
                                        },
                                    },
                                ],
                            },
                        ]
                        : []),
                ],
                ...(teamIds.length
                    ? {
                        user: {
                            is: {
                                teamId: teamIds.length === 1 ? teamIds[0] : { in: teamIds },
                            },
                        },
                    }
                    : {}),
            },
            select: {
                id: true,
                employeeCode: true,
                devicePin: true,
                name: true,
                designation: true,
                joiningDate: true,
                department: true,
                userId: true,
            },
        });
        const ordered = matched.slice().sort((a, b) => compareEmployeeIds({
            employeeCode: a.employeeCode,
            devicePin: a.devicePin,
            name: a.name,
        }, {
            employeeCode: b.employeeCode,
            devicePin: b.devicePin,
            name: b.name,
        }, 'asc'));
        const total = ordered.length;
        const pageEmployees = paginate
            ? ordered.slice((page - 1) * pageSize, page * pageSize)
            : ordered;
        const employeeIds = pageEmployees.map((employee) => employee.id);
        const built = employeeIds.length
            ? await this.listDaily(organizationId, {
                from,
                to,
                employeeIds,
            })
            : [];
        const rows = Array.isArray(built) ? built : built.items;
        const userIds = pageEmployees
            .map((row) => row.userId)
            .filter((id) => Boolean(id));
        const users = userIds.length
            ? await this.prisma.user.findMany({
                where: { organizationId, id: { in: userIds } },
                select: { id: true, team: { select: { name: true } } },
            })
            : [];
        const teamByUser = new Map(users.map((user) => [user.id, user.team?.name?.trim() || null]));
        const daysByEmployee = new Map();
        for (const row of rows) {
            const list = daysByEmployee.get(row.employeeId) ?? [];
            list.push(row);
            daysByEmployee.set(row.employeeId, list);
        }
        const visible = pageEmployees.filter((employee) => {
            const days = daysByEmployee.get(employee.id) ?? [];
            return days.some((day) => day.status !== 'not_employed');
        });
        const serialOffset = paginate ? (page - 1) * pageSize : 0;
        return {
            from,
            to,
            dates,
            total,
            page: paginate ? page : 1,
            pageSize: paginate ? pageSize : Math.max(1, total),
            employees: visible.map((employee, index) => {
                const byDate = new Map((daysByEmployee.get(employee.id) ?? []).map((day) => [day.date, day]));
                const days = dates
                    .map((date) => byDate.get(date))
                    .filter((day) => Boolean(day));
                return {
                    serial: serialOffset + index + 1,
                    employeeId: employee.id,
                    idNo: employee.employeeCode?.trim() || employee.devicePin,
                    name: employee.name,
                    designation: employee.designation?.trim() || null,
                    joiningDate: employee.joiningDate?.trim() || null,
                    team: employee.userId ? (teamByUser.get(employee.userId) ?? null) : null,
                    department: employee.department?.trim() || null,
                    days,
                    totals: (0, attendance_report_util_1.attendanceReportTotals)(days),
                };
            }),
        };
    }
    /** Team and department lists for the attendance report filters. */
    async listAttendanceReportFilters(organizationId) {
        const [departments, teams] = await Promise.all([
            this.listHrOptions(organizationId, 'department', false),
            this.prisma.team.findMany({
                where: { organizationId },
                orderBy: { name: 'asc' },
                select: { id: true, name: true },
            }),
        ]);
        return {
            departments: departments
                .filter((row) => row.isActive !== false)
                .map((row) => row.label),
            teams,
        };
    }
    async getPeriodSummary(organizationId, options) {
        const from = options.from.trim();
        const to = options.to.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
        if (attendanceRangeDays(from, to) > types_1.ATTENDANCE_MAX_RANGE_DAYS) {
            throw new common_1.BadRequestException(`Pick a range of up to ${types_1.ATTENDANCE_MAX_RANGE_DAYS} days.`);
        }
        const clamped = (0, attendance_daily_util_1.clampRangeToToday)(from, to, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (!clamped) {
            return (0, attendance_daily_util_1.summarizeDailyRows)([], from, from, options.employeeId);
        }
        const rows = await this.listDaily(organizationId, {
            ...options,
            from: clamped.from,
            to: clamped.to,
        });
        const flat = Array.isArray(rows) ? rows : rows.items;
        return (0, attendance_daily_util_1.summarizeDailyRows)(flat, clamped.from, clamped.to, options.employeeId);
    }
    async getTodayAlerts(organizationId) {
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const policy = await this.getPolicy(organizationId);
        const rows = await this.listDaily(organizationId, {
            from: today,
            to: today,
            todayPendingAsUpcoming: false,
        });
        const flat = Array.isArray(rows) ? rows : rows.items;
        const todayRows = flat.filter((row) => row.date === today);
        return {
            ...(0, attendance_daily_util_1.buildAttendanceTodayAlerts)(todayRows, today, {
                alertWindowOpen: (0, attendance_daily_util_1.isPastAttendanceAlertCutoff)(policy),
            }),
            ...(0, attendance_daily_util_1.floorCountsFromDailyRows)(todayRows, today),
        };
    }
    /** HR dashboard: one listDaily for the range, then status + trend + requests. */
    async getHrAttendanceDashboard(organizationId, options) {
        const from = options.from.trim();
        const to = options.to.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const statusDateRaw = (options.date ?? to).trim();
        const statusDate = /^\d{4}-\d{2}-\d{2}$/.test(statusDateRaw)
            ? statusDateRaw
            : today;
        // Cover both the trend range and the status day in one heavy pass.
        const rangeFrom = statusDate < from ? statusDate : from;
        const rangeTo = statusDate > to ? statusDate : to;
        const clamped = (0, attendance_daily_util_1.clampRangeToToday)(rangeFrom, rangeTo, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const [daily, pending, requests] = await Promise.all([
            clamped
                ? this.listDaily(organizationId, {
                    from: clamped.from,
                    to: clamped.to,
                    todayPendingAsUpcoming: false,
                })
                : Promise.resolve([]),
            this.countHrPendingQueues(organizationId),
            this.getHrRequestsOverview(organizationId, from, to),
        ]);
        const flat = Array.isArray(daily) ? daily : daily.items;
        const trendClamped = (0, attendance_daily_util_1.clampRangeToToday)(from, to, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        return {
            status: this.buildHrAttendanceStatusFromRows(flat, statusDate, pending),
            trend: this.buildHrAttendanceTrendFromRows(flat, trendClamped?.from ?? from, trendClamped?.to ?? to),
            requests,
        };
    }
    async countHrPendingQueues(organizationId) {
        const [leavePending, lateConsiderPending, correctionPending] = await Promise.all([
            this.prisma.leaveRequest.count({
                where: {
                    organizationId,
                    status: { in: ['pending', 'pending_manager'] },
                },
            }),
            this.prisma.attendanceLateConsideration.count({
                where: {
                    organizationId,
                    status: { in: ['pending', 'pending_manager'] },
                },
            }),
            this.prisma.attendanceCorrectionRequest.count({
                where: {
                    organizationId,
                    status: { in: ['pending', 'pending_manager'] },
                },
            }),
        ]);
        return { leavePending, lateConsiderPending, correctionPending };
    }
    buildHrAttendanceStatusFromRows(rows, date, pending) {
        const dayRows = rows.filter((row) => row.date === date);
        const expected = dayRows.filter((row) => row.status !== 'weekend' &&
            row.status !== 'holiday' &&
            row.status !== 'no_shift' &&
            row.status !== 'upcoming' &&
            row.status !== 'not_employed').length;
        return {
            date,
            present: dayRows.filter((row) => row.status === 'present').length,
            absent: dayRows.filter((row) => row.status === 'absent').length,
            late: dayRows.filter((row) => row.isLate && !row.lateConsidered).length,
            earlyLeave: dayRows.filter((row) => row.isEarlyLeave).length,
            onLeave: dayRows.filter((row) => row.status === 'leave').length,
            lateConsidered: dayRows.filter((row) => row.lateConsidered).length,
            leavePending: pending.leavePending,
            lateConsiderPending: pending.lateConsiderPending,
            correctionPending: pending.correctionPending,
            expected,
        };
    }
    buildHrAttendanceTrendFromRows(rows, from, to) {
        if (from > to) {
            return {
                from,
                to,
                points: [],
                totals: { present: 0, absent: 0, late: 0, leave: 0, duty: 0 },
            };
        }
        const byDate = new Map();
        for (const ymd of (0, attendance_daily_util_1.eachDateInclusive)(from, to)) {
            byDate.set(ymd, { present: 0, absent: 0, late: 0, leave: 0, duty: 0 });
        }
        for (const row of rows) {
            const bucket = byDate.get(row.date);
            if (!bucket)
                continue;
            const expected = row.status !== 'weekend' &&
                row.status !== 'holiday' &&
                row.status !== 'no_shift' &&
                row.status !== 'upcoming' &&
                row.status !== 'not_employed';
            if (expected)
                bucket.duty += 1;
            if (row.status === 'present')
                bucket.present += 1;
            if (row.status === 'absent')
                bucket.absent += 1;
            if (row.status === 'leave')
                bucket.leave += 1;
            if (row.isLate && !row.lateConsidered)
                bucket.late += 1;
        }
        const rate = (part, whole) => whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
        const points = [...byDate.entries()].map(([date, counts]) => ({
            date,
            label: shortAttendanceDayLabel(date),
            present: counts.present,
            absent: counts.absent,
            late: counts.late,
            leave: counts.leave,
            duty: counts.duty,
            presentRate: rate(counts.present, counts.duty),
            absentRate: rate(counts.absent, counts.duty),
            lateRate: rate(counts.late, counts.duty),
        }));
        const totals = points.reduce((acc, point) => {
            acc.present += point.present;
            acc.absent += point.absent;
            acc.late += point.late;
            acc.leave += point.leave;
            acc.duty += point.duty;
            return acc;
        }, { present: 0, absent: 0, late: 0, leave: 0, duty: 0 });
        return { from, to, points, totals };
    }
    async getHrAttendanceStatus(organizationId, date) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            throw new common_1.BadRequestException('date must be YYYY-MM-DD');
        }
        const [daily, pending] = await Promise.all([
            this.listDaily(organizationId, {
                from: date,
                to: date,
                todayPendingAsUpcoming: false,
            }),
            this.countHrPendingQueues(organizationId),
        ]);
        const flat = Array.isArray(daily) ? daily : daily.items;
        return this.buildHrAttendanceStatusFromRows(flat, date, pending);
    }
    async getHrAttendanceTrend(organizationId, from, to) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
        const clamped = (0, attendance_daily_util_1.clampRangeToToday)(from, to, attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        if (!clamped) {
            return {
                from,
                to,
                points: [],
                totals: { present: 0, absent: 0, late: 0, leave: 0, duty: 0 },
            };
        }
        const rows = await this.listDaily(organizationId, {
            from: clamped.from,
            to: clamped.to,
            todayPendingAsUpcoming: false,
        });
        const flat = Array.isArray(rows) ? rows : rows.items;
        return this.buildHrAttendanceTrendFromRows(flat, clamped.from, clamped.to);
    }
    async getHrRequestsOverview(organizationId, from, to) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            throw new common_1.BadRequestException('from/to must be YYYY-MM-DD');
        }
        if (from > to)
            throw new common_1.BadRequestException('from must be <= to');
        const fromAt = new Date(`${from}T00:00:00+06:00`);
        const toAt = new Date(`${to}T23:59:59.999+06:00`);
        const createdWhere = { gte: fromAt, lte: toAt };
        const listTake = 5;
        const punchedAt = { gte: fromAt, lte: toAt };
        const manualWhere = {
            organizationId,
            serialNumber: 'MANUAL',
            deletedAt: null,
            punchedAt,
        };
        const [leaveRows, lateRows, correctionRows, manualRows, leaveCount, lateCount, correctionCount, manualCount,] = await Promise.all([
            this.prisma.leaveRequest.findMany({
                where: { organizationId, createdAt: createdWhere },
                include: {
                    employee: { select: { id: true, name: true } },
                    leaveType: { select: { name: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: listTake,
            }),
            this.prisma.attendanceLateConsideration.findMany({
                where: { organizationId, createdAt: createdWhere },
                include: {
                    employee: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: listTake,
            }),
            this.prisma.attendanceCorrectionRequest.findMany({
                where: { organizationId, createdAt: createdWhere },
                include: {
                    employee: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: listTake,
            }),
            this.prisma.attendancePunch.findMany({
                where: manualWhere,
                include: {
                    employee: { select: { id: true, name: true } },
                },
                orderBy: { punchedAt: 'desc' },
                take: listTake,
            }),
            this.prisma.leaveRequest.count({
                where: { organizationId, createdAt: createdWhere },
            }),
            this.prisma.attendanceLateConsideration.count({
                where: { organizationId, createdAt: createdWhere },
            }),
            this.prisma.attendanceCorrectionRequest.count({
                where: { organizationId, createdAt: createdWhere },
            }),
            this.prisma.attendancePunch.count({ where: manualWhere }),
        ]);
        const leaveHref = '/dashboard/hr/leave';
        const lateHref = '/dashboard/hr/leave?tab=late';
        const correctionHref = '/dashboard/hr/corrections';
        const manualHref = '/dashboard/hr/attendance';
        const leaveItems = leaveRows.map((row) => ({
            id: row.id,
            kind: 'leave',
            kindLabel: 'Leave',
            employeeId: row.employeeId,
            employeeName: row.employee?.name ?? 'Employee',
            summary: `${row.leaveType?.name ?? 'Leave'}: ${row.fromDate}${row.toDate !== row.fromDate ? ` → ${row.toDate}` : ''} (${row.days}d)`,
            detail: row.reason?.trim() || null,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
            href: leaveHref,
        }));
        const lateItems = lateRows.map((row) => ({
            id: row.id,
            kind: 'late_consider',
            kindLabel: 'Late consider',
            employeeId: row.employeeId,
            employeeName: row.employee?.name ?? 'Employee',
            summary: `Late consider · ${row.date}`,
            detail: row.remark?.trim() || null,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
            href: lateHref,
        }));
        const correctionItems = correctionRows.map((row) => ({
            id: row.id,
            kind: 'correction',
            kindLabel: 'Correction',
            employeeId: row.employeeId,
            employeeName: row.employee?.name ?? 'Employee',
            summary: `Punch fix · ${row.date}`,
            detail: row.reason?.trim() || null,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
            href: correctionHref,
        }));
        const manualItems = manualRows.map((row) => {
            const when = row.punchedAt.toLocaleString('en-GB', {
                timeZone: attendance_daily_util_1.ATTENDANCE_TIMEZONE,
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
            });
            return {
                id: row.id,
                kind: 'manual_punch',
                kindLabel: 'Manual punch',
                employeeId: row.employeeId,
                employeeName: row.employee?.name ?? row.devicePin,
                summary: `Manual punch · ${when}`,
                detail: row.rawLine?.trim() || null,
                status: 'recorded',
                createdAt: row.createdAt.toISOString(),
                href: manualHref,
            };
        });
        return {
            from,
            to,
            sections: [
                {
                    id: 'leave',
                    label: 'Leave requests',
                    total: leaveCount,
                    href: leaveHref,
                    items: leaveItems,
                },
                {
                    id: 'late_consider',
                    label: 'Late consider',
                    total: lateCount,
                    href: lateHref,
                    items: lateItems,
                },
                {
                    id: 'correction',
                    label: 'Attendance correction',
                    total: correctionCount,
                    href: correctionHref,
                    items: correctionItems,
                },
                {
                    id: 'manual_punch',
                    label: 'Manual punch',
                    total: manualCount,
                    href: manualHref,
                    items: manualItems,
                },
            ],
        };
    }
    /** Confirmed late/absent (after grace) + early leave. */
    async todayAlertBadgeCount(organizationId) {
        const alerts = await this.getTodayAlerts(organizationId);
        return alerts.badgeCount;
    }
    /** Sidebar badge — confirmed alerts + pending correction requests. */
    async todayNavBadgeCount(organizationId) {
        const [alerts, pending] = await Promise.all([
            this.todayAlertBadgeCount(organizationId),
            this.pendingCorrectionCount(organizationId),
        ]);
        return alerts + pending;
    }
    /** Notify HR when confirmed attendance issues exist today (deduped 12h). */
    async scanAndNotifyLateAbsent() {
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return;
        try {
            const orgs = await this.prisma.attendanceEmployee.groupBy({
                by: ['organizationId'],
                where: { isActive: true },
            });
            for (const { organizationId } of orgs) {
                const alerts = await this.getTodayAlerts(organizationId);
                if (alerts.badgeCount <= 0)
                    continue;
                const href = `/dashboard/hr/attendance?date=${alerts.date}`;
                const recent = await this.notifications.wasRecentlyNotified({
                    organizationId,
                    type: 'attendance_alert',
                    withinMs: ALERT_NOTIFY_COOLDOWN_MS,
                    hrefContains: alerts.date,
                });
                if (recent)
                    continue;
                const parts = [];
                if (alerts.alertWindowOpen && alerts.absentCount > 0) {
                    parts.push(alerts.absentCount === 1
                        ? '1 absent'
                        : `${alerts.absentCount} absent`);
                }
                if (alerts.alertWindowOpen && alerts.lateCount > 0) {
                    parts.push(alerts.lateCount === 1 ? '1 late' : `${alerts.lateCount} late`);
                }
                if (alerts.earlyLeaveCount > 0) {
                    parts.push(alerts.earlyLeaveCount === 1
                        ? '1 early leave'
                        : `${alerts.earlyLeaveCount} early leave`);
                }
                if (!parts.length)
                    continue;
                this.notifications.notifySafe({
                    organizationId,
                    type: 'attendance_alert',
                    title: `Attendance: ${parts.join(' · ')} today`,
                    body: 'Open HR attendance to review late, absent, and early-leave employees.',
                    href,
                });
            }
        }
        catch (err) {
            this.logger.warn(`attendance alert scan failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
};
exports.AttendanceService = AttendanceService;
exports.AttendanceService = AttendanceService = AttendanceService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__param(6, (0, common_1.Inject)((0, common_1.forwardRef)(() => rbac_service_1.RbacService))),
    tslib_1.__param(10, (0, common_1.Optional)()),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService,
        leave_service_1.LeaveService,
        roster_service_1.RosterService,
        object_storage_service_1.ObjectStorageService,
        hr_people_service_1.HrPeopleService,
        rbac_service_1.RbacService,
        employee_self_service_service_1.EmployeeSelfServiceService,
        payroll_activity_service_1.PayrollActivityService,
        permission_resolver_service_1.PermissionResolverService,
        core_1.ModuleRef])
], AttendanceService);
/**
 * Employees on the books for any day in [from, to]: active, or deactivated with a
 * last working date inside/after the range; and joined on or before `to`.
 */
function attendanceRangeDays(from, to) {
    const start = Date.parse(`${from}T00:00:00Z`);
    const end = Date.parse(`${to}T00:00:00Z`);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start)
        return 0;
    return Math.round((end - start) / 86_400_000) + 1;
}
function employedDuringRangeWhere(from, to) {
    return {
        AND: [
            {
                OR: [
                    { isActive: true, lastWorkingDate: null },
                    { lastWorkingDate: { gte: from } },
                ],
            },
            { OR: [{ joiningDate: null }, { joiningDate: { lte: to } }] },
        ],
    };
}
function parseHm(hm) {
    const [h, m] = hm.split(':').map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
}
function assertEmploymentWindow(joining, lastWorking) {
    const j = joining?.trim() || null;
    const l = lastWorking?.trim() || null;
    if (j && l && l < j) {
        throw new common_1.BadRequestException('Last working date cannot be before the joining date');
    }
}
