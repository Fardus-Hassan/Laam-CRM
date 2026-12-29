"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmployeeCareerService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const notifications_service_1 = require("./notifications.service");
const prisma_service_1 = require("../prisma/prisma.service");
const attendance_daily_util_1 = require("./attendance-daily.util");
const ATTENDANCE_TIMEZONE = 'Asia/Dhaka';
const TRACKS = [
    'probation',
    'intern',
    'trainee',
    'permanent',
    'contract',
];
function parseTrack(value) {
    if (!value)
        return null;
    return TRACKS.includes(value)
        ? value
        : null;
}
function clampCareerPageSize(value) {
    const n = Number(value);
    if (!Number.isFinite(n))
        return 10;
    return Math.min(50, Math.max(1, Math.floor(n)));
}
function clampCareerPage(value, total, pageSize) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const n = Number(value);
    const requested = Number.isFinite(n) ? Math.floor(n) : 1;
    return Math.min(pages, Math.max(1, requested));
}
function daysBetween(fromYmd, toYmd) {
    const a = Date.parse(`${fromYmd}T00:00:00+06:00`);
    const b = Date.parse(`${toYmd}T00:00:00+06:00`);
    return Math.round((b - a) / 86_400_000);
}
let EmployeeCareerService = class EmployeeCareerService {
    constructor(prisma, notifications) {
        this.prisma = prisma;
        this.notifications = notifications;
    }
    /** Prisma delegate — fails loudly if client was generated before the career migration. */
    events() {
        const client = this.prisma;
        if (!client.employeeCareerEvent) {
            throw new common_1.BadRequestException('Career module not ready — restart API after prisma generate');
        }
        return client.employeeCareerEvent;
    }
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    async getEmployeeOrThrow(organizationId, employeeId) {
        const row = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Employee not found');
        return row;
    }
    mapEvent(row) {
        return {
            id: row.id,
            employeeId: row.employeeId,
            kind: row.kind,
            effectiveDate: row.effectiveDate,
            previousTrack: parseTrack(row.previousTrack),
            nextTrack: parseTrack(row.nextTrack),
            previousDate: row.previousDate,
            nextDate: row.nextDate,
            previousDesignation: row.previousDesignation,
            nextDesignation: row.nextDesignation,
            notes: row.notes,
            createdByUserId: row.createdByUserId,
            createdByName: row.createdBy?.name ?? null,
            createdAt: row.createdAt.toISOString(),
        };
    }
    async listEvents(organizationId, employeeId, options = {}) {
        await this.getEmployeeOrThrow(organizationId, employeeId);
        const pageSize = clampCareerPageSize(options.pageSize);
        const where = { organizationId, employeeId };
        const total = await this.events().count({ where });
        const page = clampCareerPage(options.page, total, pageSize);
        const rows = total === 0
            ? []
            : await this.events().findMany({
                where,
                orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            });
        const creatorIds = [
            ...new Set(rows.map((r) => r.createdByUserId).filter((id) => Boolean(id))),
        ];
        const creators = creatorIds.length === 0
            ? []
            : await this.prisma.user.findMany({
                where: { organizationId, id: { in: creatorIds } },
                select: { id: true, name: true },
            });
        const byId = new Map(creators.map((c) => [c.id, c]));
        return {
            items: rows.map((r) => this.mapEvent({
                ...r,
                createdBy: r.createdByUserId
                    ? (byId.get(r.createdByUserId) ?? null)
                    : null,
            })),
            total,
            page,
            pageSize,
        };
    }
    async writeEvent(organizationId, employeeId, data) {
        await this.events().create({
            data: {
                organizationId,
                employeeId,
                kind: data.kind,
                effectiveDate: data.effectiveDate,
                previousTrack: data.previousTrack ?? null,
                nextTrack: data.nextTrack ?? null,
                previousDate: data.previousDate ?? null,
                nextDate: data.nextDate ?? null,
                previousDesignation: data.previousDesignation ?? null,
                nextDesignation: data.nextDesignation ?? null,
                notes: data.notes?.trim() || null,
                createdByUserId: data.createdByUserId ?? null,
            },
        });
    }
    async setTrack(organizationId, employeeId, payload, actorUserId) {
        const emp = await this.getEmployeeOrThrow(organizationId, employeeId);
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), ATTENDANCE_TIMEZONE);
        const endsOn = payload.track === 'permanent' ? null : payload.endsOn?.trim() || null;
        if (payload.track !== 'permanent' && !endsOn) {
            throw new common_1.BadRequestException('Set an end date for probation / intern / trainee / contract');
        }
        const remind = payload.remindDaysBefore ?? emp.careerRemindDaysBefore ?? 14;
        await this.prisma.attendanceEmployee.update({
            where: { id: employeeId },
            data: {
                careerTrack: payload.track,
                careerTrackEndsOn: endsOn,
                careerRemindDaysBefore: remind,
                ...(payload.track === 'intern' || payload.track === 'trainee'
                    ? { employmentType: payload.track }
                    : {}),
            },
        });
        await this.writeEvent(organizationId, employeeId, {
            kind: 'track_set',
            effectiveDate: payload.effectiveDate?.trim() || today,
            previousTrack: emp.careerTrack,
            nextTrack: payload.track,
            previousDate: emp.careerTrackEndsOn,
            nextDate: endsOn,
            notes: payload.notes,
            createdByUserId: actorUserId,
        });
        return { ok: true };
    }
    async extendTrack(organizationId, employeeId, payload, actorUserId) {
        const emp = await this.getEmployeeOrThrow(organizationId, employeeId);
        if (!emp.careerTrack || emp.careerTrack === 'permanent') {
            throw new common_1.BadRequestException('No active track to extend');
        }
        const endsOn = payload.endsOn.trim();
        if (emp.careerTrackEndsOn && endsOn <= emp.careerTrackEndsOn) {
            throw new common_1.BadRequestException('New end date must be after the current end date');
        }
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), ATTENDANCE_TIMEZONE);
        const remind = payload.remindDaysBefore ?? emp.careerRemindDaysBefore ?? 14;
        await this.prisma.attendanceEmployee.update({
            where: { id: employeeId },
            data: {
                careerTrackEndsOn: endsOn,
                careerRemindDaysBefore: remind,
            },
        });
        await this.writeEvent(organizationId, employeeId, {
            kind: 'track_extended',
            effectiveDate: today,
            previousTrack: emp.careerTrack,
            nextTrack: emp.careerTrack,
            previousDate: emp.careerTrackEndsOn,
            nextDate: endsOn,
            notes: payload.notes,
            createdByUserId: actorUserId,
        });
        return { ok: true };
    }
    async makePermanent(organizationId, employeeId, payload, actorUserId) {
        const emp = await this.getEmployeeOrThrow(organizationId, employeeId);
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), ATTENDANCE_TIMEZONE);
        const effective = payload.effectiveDate?.trim() || today;
        await this.prisma.attendanceEmployee.update({
            where: { id: employeeId },
            data: {
                careerTrack: 'permanent',
                careerTrackEndsOn: null,
                employmentType: emp.employmentType === 'intern' || emp.employmentType === 'trainee'
                    ? 'full_time'
                    : emp.employmentType,
            },
        });
        await this.writeEvent(organizationId, employeeId, {
            kind: 'made_permanent',
            effectiveDate: effective,
            previousTrack: emp.careerTrack,
            nextTrack: 'permanent',
            previousDate: emp.careerTrackEndsOn,
            nextDate: null,
            notes: payload.notes,
            createdByUserId: actorUserId,
        });
        return { ok: true };
    }
    async setPromotionReview(organizationId, employeeId, payload, actorUserId) {
        const emp = await this.getEmployeeOrThrow(organizationId, employeeId);
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), ATTENDANCE_TIMEZONE);
        const next = payload.nextPromotionOn?.trim() || null;
        const remind = payload.remindDaysBefore ?? emp.promotionRemindDaysBefore ?? 30;
        await this.prisma.attendanceEmployee.update({
            where: { id: employeeId },
            data: {
                nextPromotionOn: next,
                promotionRemindDaysBefore: next ? remind : null,
            },
        });
        await this.writeEvent(organizationId, employeeId, {
            kind: 'promotion_scheduled',
            effectiveDate: today,
            previousDate: emp.nextPromotionOn,
            nextDate: next,
            previousDesignation: emp.designation,
            nextDesignation: emp.designation,
            notes: payload.notes,
            createdByUserId: actorUserId,
        });
        return { ok: true };
    }
    async completePromotion(organizationId, employeeId, payload, actorUserId) {
        const emp = await this.getEmployeeOrThrow(organizationId, employeeId);
        const newDesignation = payload.newDesignation.trim();
        const nextReview = payload.nextPromotionOn?.trim() || null;
        const remind = payload.remindDaysBefore ?? emp.promotionRemindDaysBefore ?? 30;
        await this.prisma.attendanceEmployee.update({
            where: { id: employeeId },
            data: {
                designation: newDesignation,
                nextPromotionOn: nextReview,
                promotionRemindDaysBefore: nextReview ? remind : null,
                careerTrack: emp.careerTrack === 'permanent' || !emp.careerTrack
                    ? 'permanent'
                    : emp.careerTrack,
            },
        });
        await this.writeEvent(organizationId, employeeId, {
            kind: 'promotion_completed',
            effectiveDate: payload.effectiveDate.trim(),
            previousDesignation: emp.designation,
            nextDesignation: newDesignation,
            previousDate: emp.nextPromotionOn,
            nextDate: nextReview,
            notes: payload.notes,
            createdByUserId: actorUserId,
        });
        return { ok: true };
    }
    async listDueSoon(organizationId, withinDays = 45) {
        const today = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), ATTENDANCE_TIMEZONE);
        const horizonMs = Date.parse(`${today}T00:00:00+06:00`) + withinDays * 86_400_000;
        const horizon = (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(horizonMs), ATTENDANCE_TIMEZONE);
        const rows = await this.prisma.attendanceEmployee.findMany({
            where: {
                organizationId,
                isActive: true,
                OR: [
                    {
                        careerTrackEndsOn: { gte: today, lte: horizon },
                        careerTrack: { in: ['probation', 'intern', 'trainee', 'contract'] },
                    },
                    { nextPromotionOn: { gte: today, lte: horizon } },
                ],
            },
            select: {
                id: true,
                name: true,
                designation: true,
                careerTrack: true,
                careerTrackEndsOn: true,
                careerRemindDaysBefore: true,
                nextPromotionOn: true,
                promotionRemindDaysBefore: true,
            },
            orderBy: { name: 'asc' },
            take: 500,
        });
        const out = [];
        for (const r of rows) {
            if (r.careerTrackEndsOn &&
                r.careerTrack &&
                r.careerTrack !== 'permanent' &&
                r.careerTrackEndsOn >= today &&
                r.careerTrackEndsOn <= horizon) {
                const daysRemaining = daysBetween(today, r.careerTrackEndsOn);
                const window = r.careerRemindDaysBefore ?? 14;
                if (daysRemaining <= window) {
                    out.push({
                        employeeId: r.id,
                        employeeName: r.name,
                        kind: 'track_end',
                        dueOn: r.careerTrackEndsOn,
                        daysRemaining,
                        track: parseTrack(r.careerTrack),
                        designation: r.designation,
                    });
                }
            }
            if (r.nextPromotionOn &&
                r.nextPromotionOn >= today &&
                r.nextPromotionOn <= horizon) {
                const daysRemaining = daysBetween(today, r.nextPromotionOn);
                const window = r.promotionRemindDaysBefore ?? 30;
                if (daysRemaining <= window) {
                    out.push({
                        employeeId: r.id,
                        employeeName: r.name,
                        kind: 'promotion_review',
                        dueOn: r.nextPromotionOn,
                        daysRemaining,
                        track: parseTrack(r.careerTrack),
                        designation: r.designation,
                    });
                }
            }
        }
        return out.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    }
    async getDueSoonQueue(organizationId, withinDays = 45) {
        const items = await this.listDueSoon(organizationId, withinDays);
        return { count: items.length, items: items.slice(0, 6) };
    }
    /**
     * Fan-out due-soon items to users with attendance.manage (once per day per item).
     */
    async notifyDueSoon(organizationId) {
        const due = await this.listDueSoon(organizationId, 60);
        if (due.length === 0)
            return { sent: 0 };
        let sent = 0;
        for (const item of due) {
            const title = item.kind === 'promotion_review'
                ? `Promotion review soon: ${item.employeeName}`
                : `${item.track ?? 'Track'} ending soon: ${item.employeeName}`;
            const body = item.kind === 'promotion_review'
                ? `${item.employeeName}'s promotion review is on ${item.dueOn} (${item.daysRemaining} day(s) left).`
                : `${item.employeeName}'s ${item.track ?? 'track'} ends on ${item.dueOn} (${item.daysRemaining} day(s) left). Extend or make permanent.`;
            const href = `/dashboard/hr/employees/${item.employeeId}?tab=career`;
            const recent = await this.notifications.wasRecentlyNotified({
                organizationId,
                type: 'hr_career_due',
                withinMs: 20 * 60 * 60 * 1000,
                hrefContains: item.employeeId,
            });
            if (recent)
                continue;
            this.notifications.notifySafe({
                organizationId,
                type: 'hr_career_due',
                title,
                body,
                href,
            });
            sent += 1;
        }
        return { sent };
    }
};
exports.EmployeeCareerService = EmployeeCareerService;
exports.EmployeeCareerService = EmployeeCareerService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__param(0, (0, common_1.Inject)(prisma_service_1.PrismaService)),
    tslib_1.__param(1, (0, common_1.Inject)(notifications_service_1.NotificationsService)),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService])
], EmployeeCareerService);
