import { Injectable, MessageEvent } from '@nestjs/common';
import type { StaffPresence, UserRole } from '@laam/types';
import { ROLE_LABELS } from '@laam/types';
import { Observable, Subject, filter, interval, map, merge } from 'rxjs';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';

/** A hidden tab can only ping about once a minute. Stay away until this lapses. */
const FRESH_MS = 3 * 60_000;
const SWEEP_MS = 15_000;
const DIRECTORY_MS = 20_000;
const PERSIST_MS = 60_000;

type TabBeat = { seen: number; state: 'active' | 'away' };
type LiveSession = { tabs: Map<string, TabBeat>; lastActiveMs: number };
type DirectoryPerson = Omit<StaffPresence, 'online' | 'status' | 'lastSeenAt'> & { dbLastSeen: string | null };

@Injectable()
export class StaffPresenceService {
  private readonly sessions = new Map<string, Map<string, LiveSession>>();
  private readonly directoryCache = new Map<string, { at: number; people: DirectoryPerson[] }>();
  private readonly persistedAt = new Map<string, number>();
  private readonly bus = new Subject<string>();
  private readonly sweepTimer: ReturnType<typeof setInterval>;

  constructor(private readonly prisma: PrismaService) {
    this.sweepTimer = setInterval(() => this.sweep(), SWEEP_MS);
    this.sweepTimer.unref?.();
  }

  watch(organizationId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      let active = true;
      const send = (payload: { type: string; people?: StaffPresence[] }) => {
        if (!active) return;
        subscriber.next({ data: payload } as MessageEvent);
      };
      const push = () => {
        void this.list(organizationId)
          .then((people) => send({ type: 'presence', people }))
          .catch(() => undefined);
      };
      push();
      const sub = merge(
        this.bus.pipe(
          filter((orgId) => orgId === organizationId),
          map(() => 'refresh' as const),
        ),
        interval(25_000).pipe(map(() => 'ping' as const)),
      ).subscribe((kind) => {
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

  async list(organizationId: string): Promise<StaffPresence[]> {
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
        if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
        const aSeen = a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0;
        const bSeen = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0;
        if (aSeen !== bSeen) return bSeen - aSeen;
        return a.name.localeCompare(b.name);
      });
  }

  heartbeat(
    organizationId: string,
    userId: string,
    tabId: string,
    state: 'active' | 'away',
  ) {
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
    if (before !== this.statusOf(session)) this.bus.next(organizationId);
  }

  leave(organizationId: string, userId: string, tabId: string) {
    const org = this.sessions.get(organizationId);
    const session = org?.get(userId);
    if (!session) return;
    const before = this.statusOf(session);
    session.tabs.delete(tabId);
    if (session.tabs.size === 0) org?.delete(userId);
    this.remember(userId, true);
    if (before !== 'offline' && this.statusOf(org?.get(userId)) === 'offline') {
      this.bus.next(organizationId);
    } else if (before !== this.statusOf(org?.get(userId))) {
      this.bus.next(organizationId);
    }
  }

  private orgSessions(organizationId: string) {
    let org = this.sessions.get(organizationId);
    if (!org) {
      org = new Map();
      this.sessions.set(organizationId, org);
    }
    return org;
  }

  private statusOf(session: LiveSession | undefined): StaffPresence['status'] {
    if (!session) return 'offline';
    const now = Date.now();
    let away = false;
    for (const tab of session.tabs.values()) {
      if (now - tab.seen > FRESH_MS) continue;
      if (tab.state === 'active') return 'online';
      away = true;
    }
    return away ? 'away' : 'offline';
  }

  private sweep() {
    const now = Date.now();
    for (const [orgId, people] of this.sessions) {
      let changed = false;
      for (const [userId, session] of people) {
        const before = this.statusOf(session);
        for (const [tabId, tab] of session.tabs) {
          if (now - tab.seen > FRESH_MS) session.tabs.delete(tabId);
        }
        if (session.tabs.size === 0) {
          people.delete(userId);
          this.remember(userId, true);
        }
        if (before !== this.statusOf(people.get(userId))) changed = true;
      }
      if (people.size === 0) this.sessions.delete(orgId);
      if (changed) this.bus.next(orgId);
    }
  }

  private remember(userId: string, force = false) {
    const now = Date.now();
    const previous = this.persistedAt.get(userId) ?? 0;
    if (!force && now - previous < PERSIST_MS) return;
    this.persistedAt.set(userId, now);
    void this.persistLastSeen(userId);
  }

  private async persistLastSeen(userId: string) {
    if (!(await databaseIsWritable(this.prisma))) return;
    await this.prisma.user
      .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }

  private async directory(organizationId: string): Promise<DirectoryPerson[]> {
    const cached = this.directoryCache.get(organizationId);
    if (cached && Date.now() - cached.at < DIRECTORY_MS) return cached.people;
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
      const employee =
        row.attendanceEmployees.find((item) => item.employeeCode?.trim()) ??
        row.attendanceEmployees[0];
      const roleName = row.customRole?.name?.trim();
      const systemRole = row.systemRole as UserRole;
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        roleLabel: roleName || ROLE_LABELS[systemRole] || row.systemRole,
        employeeId: employee?.id ?? null,
        employeeCode: employee?.employeeCode?.trim() || null,
        avatarUrl: employee?.imageUrl?.trim() || null,
        dbLastSeen: row.lastSeenAt?.toISOString() ?? null,
      };
    });
    this.directoryCache.set(organizationId, { at: Date.now(), people });
    return people;
  }
}
