"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StaffPresenceService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const rxjs_1 = require("rxjs");
const database_role_1 = require("../prisma/database-role");
const prisma_service_1 = require("../prisma/prisma.service");
/** A hidden tab can only ping about once a minute. Stay away until this lapses. */
const FRESH_MS = 3 * 60_000;
const SWEEP_MS = 15_000;
const DIRECTORY_MS = 20_000;
const PERSIST_MS = 60_000;
let StaffPresenceService = class StaffPresenceService {
    constructor(prisma) {
        this.prisma = prisma;
        this.sessions = new Map();
        this.directoryCache = new Map();
        this.persistedAt = new Map();
        this.bus = new rxjs_1.Subject();
        this.sweepTimer = setInterval(() => this.sweep(), SWEEP_MS);
        this.sweepTimer.unref?.();
    }
    watch(organizationId) {
        return new rxjs_1.Observable((subscriber) => {
            let active = true;
            const send = (payload) => {
                if (!active)
                    return;
                subscriber.next({ data: payload });
            };
            const push = () => {
                void this.list(organizationId)
                    .then((people) => send({ type: 'presence', people }))
                    .catch(() => undefined);
            };
            push();
            const sub = (0, rxjs_1.merge)(this.bus.pipe((0, rxjs_1.filter)((orgId) => orgId === organizationId), (0, rxjs_1.map)(() => 'refresh')), (0, rxjs_1.interval)(25_000).pipe((0, rxjs_1.map)(() => 'ping'))).subscribe((kind) => {
                if (kind === 'ping') {
                    send({ type: 'ping' });
                    return;
                }
                push();
            });
            return () => {
                active = false;
                sub.unsubscribe();
            };
        });
    }
    async list(organizationId) {
        const people = await this.directory(organizationId);
        const live = this.sessions.get(organizationId);
        return people
            .map((person) => {
            const session = live?.get(person.id);
            const status = this.statusOf(session);
            const lastSeenAt = session
                ? new Date(session.lastActiveMs).toISOString()
                : person.dbLastSeen;
            return {
                id: person.id,
                name: person.name,
                email: person.email,
                roleLabel: person.roleLabel,
                employeeId: person.employeeId,
                employeeCode: person.employeeCode,
                avatarUrl: person.avatarUrl,
                status,
                online: status === 'online',
                lastSeenAt,
            };
        })
            .sort((a, b) => {
            const rank = { online: 0, away: 1, offline: 2 };
            if (rank[a.status] !== rank[b.status])
                return rank[a.status] - rank[b.status];
            const aSeen = a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0;
            const bSeen = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0;
            if (aSeen !== bSeen)
                return bSeen - aSeen;
            return a.name.localeCompare(b.name);
        });
    }
    heartbeat(organizationId, userId, tabId, state) {
        const org = this.orgSessions(organizationId);
        const now = Date.now();
        let session = org.get(userId);
        const before = this.statusOf(session);
        if (!session) {
            session = { tabs: new Map(), lastActiveMs: now };
            org.set(userId, session);
        }
        session.tabs.set(tabId, { seen: now, state });
        if (state === 'active') {
            session.lastActiveMs = now;
            this.remember(userId);
        }
        if (before !== this.statusOf(session))
            this.bus.next(organizationId);
    }
    leave(organizationId, userId, tabId) {
        const org = this.sessions.get(organizationId);
        const session = org?.get(userId);
        if (!session)
            return;
        const before = this.statusOf(session);
        session.tabs.delete(tabId);
        if (session.tabs.size === 0)
            org?.delete(userId);
        this.remember(userId, true);
        if (before !== 'offline' && this.statusOf(org?.get(userId)) === 'offline') {
            this.bus.next(organizationId);
        }
        else if (before !== this.statusOf(org?.get(userId))) {
            this.bus.next(organizationId);
        }
    }
    orgSessions(organizationId) {
        let org = this.sessions.get(organizationId);
        if (!org) {
            org = new Map();
            this.sessions.set(organizationId, org);
        }
        return org;
    }
    statusOf(session) {
        if (!session)
            return 'offline';
        const now = Date.now();
        let away = false;
        for (const tab of session.tabs.values()) {
            if (now - tab.seen > FRESH_MS)
                continue;
            if (tab.state === 'active')
                return 'online';
            away = true;
        }
        return away ? 'away' : 'offline';
    }
    sweep() {
        const now = Date.now();
        for (const [orgId, people] of this.sessions) {
            let changed = false;
            for (const [userId, session] of people) {
                const before = this.statusOf(session);
                for (const [tabId, tab] of session.tabs) {
                    if (now - tab.seen > FRESH_MS)
                        session.tabs.delete(tabId);
                }
                if (session.tabs.size === 0) {
                    people.delete(userId);
                    this.remember(userId, true);
                }
                if (before !== this.statusOf(people.get(userId)))
                    changed = true;
            }
            if (people.size === 0)
                this.sessions.delete(orgId);
            if (changed)
                this.bus.next(orgId);
        }
    }
    remember(userId, force = false) {
        const now = Date.now();
        const previous = this.persistedAt.get(userId) ?? 0;
        if (!force && now - previous < PERSIST_MS)
            return;
        this.persistedAt.set(userId, now);
        void this.persistLastSeen(userId);
    }
    async persistLastSeen(userId) {
        if (!(await (0, database_role_1.databaseIsWritable)(this.prisma)))
            return;
        await this.prisma.user
            .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
            .catch(() => undefined);
    }
    async directory(organizationId) {
        const cached = this.directoryCache.get(organizationId);
        if (cached && Date.now() - cached.at < DIRECTORY_MS)
            return cached.people;
        const rows = await this.prisma.user.findMany({
            where: { organizationId, status: 'active' },
            select: {
                id: true,
                name: true,
                email: true,
                systemRole: true,
                lastSeenAt: true,
                customRole: { select: { name: true } },
                attendanceEmployees: {
                    where: { isActive: true },
                    select: { id: true, imageUrl: true, employeeCode: true },
                    take: 5,
                },
            },
            orderBy: { name: 'asc' },
        });
        const people = rows.map((row) => {
            const employee = row.attendanceEmployees.find((item) => item.employeeCode?.trim()) ??
                row.attendanceEmployees[0];
            const roleName = row.customRole?.name?.trim();
            const systemRole = row.systemRole;
            return {
                id: row.id,
                name: row.name,
                email: row.email,
                roleLabel: roleName || types_1.ROLE_LABELS[systemRole] || row.systemRole,
                employeeId: employee?.id ?? null,
                employeeCode: employee?.employeeCode?.trim() || null,
                avatarUrl: employee?.imageUrl?.trim() || null,
                dbLastSeen: row.lastSeenAt?.toISOString() ?? null,
            };
        });
        this.directoryCache.set(organizationId, { at: Date.now(), people });
        return people;
    }
};
exports.StaffPresenceService = StaffPresenceService;
exports.StaffPresenceService = StaffPresenceService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], StaffPresenceService);
