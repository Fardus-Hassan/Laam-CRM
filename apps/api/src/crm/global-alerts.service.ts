import { BadRequestException, Injectable, MessageEvent, NotFoundException } from '@nestjs/common';
import { Observable, Subject, filter, interval, map, merge } from 'rxjs';
import type {
  CreateGlobalAlertPayload,
  GlobalAlert,
  GlobalAlertAttachment,
  GlobalAlertAudienceOptions,
  GlobalAlertLive,
  GlobalAlertTemplate,
  SaveGlobalAlertTemplatePayload,
  UserRole,
} from '@laam/types';
import {
  createGlobalAlertPayloadSchema,
  ROLE_LABELS,
  saveGlobalAlertTemplateSchema,
} from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';

const TENANT_ROLES: UserRole[] = [
  'org_admin',
  'ceo',
  'team_leader',
  'sales_manager',
  'sales_rep',
  'marketing_head',
  'support_agent',
  'finance',
  'viewer',
];

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'font',
  'ul',
  'ol',
  'li',
  'a',
  'h2',
  'h3',
  'blockquote',
  'div',
  'span',
]);

function sanitizeAlertHtml(raw: string): string {
  const withoutDanger = raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  return withoutDanger.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (tag, name: string, attrs: string) => {
    const tagName = name.toLowerCase();
    if (!ALLOWED_TAGS.has(tagName)) return '';
    if (tag.startsWith('</')) return `</${tagName}>`;
    if (tagName === 'br') return '<br>';
    if (tagName === 'a') {
      const href = attrs.match(/href\s*=\s*"(https?:\/\/[^"]+)"/i)?.[1];
      if (!href) return '<a>';
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">`;
    }
    if (tagName === 'font') {
      const size = attrs.match(/\bsize\s*=\s*"([1-7])"/i)?.[1];
      return size ? `<font size="${size}">` : '<font>';
    }
    const align =
      attrs.match(/text-align:\s*(left|center|right)/i)?.[1]?.toLowerCase() ??
      attrs.match(/\balign\s*=\s*"(left|center|right)"/i)?.[1]?.toLowerCase();
    if (align && (tagName === 'p' || tagName === 'div' || tagName === 'h2' || tagName === 'h3')) {
      return `<${tagName} style="text-align:${align}">`;
    }
    return `<${tagName}>`;
  });
}

function audienceLabel(
  row: {
    audienceAll: boolean;
    teamIds: string[];
    roleIds: string[];
    systemRoles: string[];
    userIds: string[];
  },
  teamName: Map<string, string>,
  roleName: Map<string, string>,
  userName: Map<string, string>,
): string {
  if (row.audienceAll) return 'Everyone';
  const names = [
    ...row.teamIds.map((id) => teamName.get(id) ?? 'Team'),
    ...row.roleIds.map((id) => roleName.get(id) ?? 'Role'),
    ...row.systemRoles.map((role) => ROLE_LABELS[role as UserRole] ?? role),
    ...row.userIds.map((id) => userName.get(id) ?? 'Person'),
  ];
  if (names.length <= 4) return names.join(', ');
  return `${names.slice(0, 3).join(', ')}, and ${names.length - 3} more`;
}

function plainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

@Injectable()
export class GlobalAlertsService {
  private readonly alertBus = new Subject<{ organizationId: string; userId?: string }>();

  constructor(private readonly prisma: PrismaService) {}

  /** Live modal updates for everyone signed in. Same style as the notification bell. */
  watchActive(organizationId: string, userId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      let active = true;
      const send = (payload: { type: string; alert?: GlobalAlert | null }) => {
        if (!active) return;
        subscriber.next({ data: payload } as MessageEvent);
      };
      const push = () => {
        void this.activeForUser(organizationId, userId)
          .then((alert) => send({ type: 'alert', alert }))
          .catch(() => undefined);
      };
      push();
      const sub = merge(
        this.alertBus.pipe(
          filter(
            (event) =>
              event.organizationId === organizationId &&
              (!event.userId || event.userId === userId),
          ),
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

  async activeForUser(organizationId: string, userId: string): Promise<GlobalAlert | null> {
    const viewer = await this.prisma.user.findFirst({
      where: { id: userId, organizationId },
      select: {
        id: true,
        teamId: true,
        customRoleId: true,
        systemRole: true,
        ledTeams: { select: { id: true } },
      },
    });
    if (!viewer) return null;

    const teamIds = [...new Set([viewer.teamId, ...viewer.ledTeams.map((team) => team.id)].filter(Boolean))] as string[];
    const now = new Date();
    const rows = await this.prisma.globalAlert.findMany({
      where: {
        organizationId,
        endedAt: null,
        OR: [
          { endsAt: null },
          { endsAt: { gt: now } },
        ],
        AND: [
          {
            OR: [
              { audienceAll: true },
              ...(teamIds.length ? teamIds.map((id) => ({ teamIds: { has: id } })) : []),
              ...(viewer.customRoleId ? [{ roleIds: { has: viewer.customRoleId } }] : []),
              { systemRoles: { has: viewer.systemRole } },
              { userIds: { has: viewer.id } },
            ],
          },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { id: true, name: true } } },
      take: 20,
    });
    if (!rows.length) return null;

    const selfIds = rows.filter((row) => row.dismissMode === 'self').map((row) => row.id);
    const dismissed = selfIds.length
      ? await this.prisma.globalAlertDismissal.findMany({
          where: { userId, alertId: { in: selfIds } },
          select: { alertId: true },
        })
      : [];
    const hidden = new Set(dismissed.map((row) => row.alertId));
    const row = rows.find((item) => item.dismissMode !== 'self' || !hidden.has(item.id));
    return row ? this.toDto(row, userId) : null;
  }

  async audienceOptions(organizationId: string): Promise<GlobalAlertAudienceOptions> {
    const [teams, roles, members] = await Promise.all([
      this.prisma.team.findMany({
        where: { organizationId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.customRole.findMany({
        where: { organizationId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.user.findMany({
        where: { organizationId, status: 'active' },
        select: { id: true, name: true, email: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return {
      teams,
      roles,
      systemRoles: TENANT_ROLES.map((id) => ({ id, name: ROLE_LABELS[id] })),
      members,
    };
  }

  async listOpen(organizationId: string): Promise<GlobalAlertLive[]> {
    const now = new Date();
    const rows = await this.prisma.globalAlert.findMany({
      where: {
        organizationId,
        endedAt: null,
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { name: true } } },
      take: 30,
    });
    const teamIds = [...new Set(rows.flatMap((row) => row.teamIds))];
    const roleIds = [...new Set(rows.flatMap((row) => row.roleIds))];
    const userIds = [...new Set(rows.flatMap((row) => row.userIds))];
    const [teams, roles, users] = await Promise.all([
      teamIds.length
        ? this.prisma.team.findMany({
            where: { organizationId, id: { in: teamIds } },
            select: { id: true, name: true },
          })
        : [],
      roleIds.length
        ? this.prisma.customRole.findMany({
            where: { organizationId, id: { in: roleIds } },
            select: { id: true, name: true },
          })
        : [],
      userIds.length
        ? this.prisma.user.findMany({
            where: { organizationId, id: { in: userIds } },
            select: { id: true, name: true },
          })
        : [],
    ]);
    const teamName = new Map(teams.map((row) => [row.id, row.name]));
    const roleName = new Map(roles.map((row) => [row.id, row.name]));
    const userName = new Map(users.map((row) => [row.id, row.name]));
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind === 'notice' ? 'notice' : 'alert',
      title: row.title,
      dismissMode:
        row.dismissMode === 'locked' || row.dismissMode === 'publisher' ? row.dismissMode : 'self',
      endsAt: row.endsAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      createdByName: row.createdBy.name,
      audienceLabel: audienceLabel(row, teamName, roleName, userName),
    }));
  }

  async listTemplates(organizationId: string): Promise<GlobalAlertTemplate[]> {
    const rows = await this.prisma.globalAlertTemplate.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
      take: 40,
    });
    const labeled = await this.labelAudiences(organizationId, rows);
    return rows.map((row, index) => this.toTemplate(row, labeled[index] ?? 'Everyone'));
  }

  async saveTemplate(
    organizationId: string,
    userId: string,
    input: SaveGlobalAlertTemplatePayload,
  ): Promise<GlobalAlertTemplate> {
    const parsed = saveGlobalAlertTemplateSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid saved message');
    }
    const bodyHtml = sanitizeAlertHtml(parsed.data.bodyHtml);
    if (plainText(bodyHtml).length < 1) {
      throw new BadRequestException('Write a message');
    }
    if (plainText(bodyHtml).length > 5000) {
      throw new BadRequestException('Message must be 5,000 characters or less');
    }
    const name = parsed.data.name.trim();
    const audience = await this.resolveAudience(organizationId, parsed.data.audience);
    const data = {
      kind: parsed.data.kind,
      title: parsed.data.title.trim(),
      bodyHtml,
      dismissMode: parsed.data.dismissMode,
      audienceAll: audience.audienceAll,
      teamIds: audience.teamIds,
      roleIds: audience.roleIds,
      systemRoles: audience.systemRoles,
      userIds: audience.userIds,
      attachments: parsed.data.attachments as GlobalAlertAttachment[],
    };
    const existing = await this.prisma.globalAlertTemplate.findFirst({
      where: { organizationId, name },
      select: { id: true },
    });
    const row = existing
      ? await this.prisma.globalAlertTemplate.update({ where: { id: existing.id }, data })
      : await this.prisma.globalAlertTemplate.create({
          data: { ...data, organizationId, name, createdById: userId },
        });
    if (!existing) {
      const count = await this.prisma.globalAlertTemplate.count({ where: { organizationId } });
      if (count > 40) {
        await this.prisma.globalAlertTemplate.delete({ where: { id: row.id } });
        throw new BadRequestException('You can save up to 40 messages');
      }
    }
    const [label] = await this.labelAudiences(organizationId, [row]);
    return this.toTemplate(row, label ?? 'Everyone');
  }

  async deleteTemplate(organizationId: string, templateId: string): Promise<void> {
    const deleted = await this.prisma.globalAlertTemplate.deleteMany({
      where: { id: templateId, organizationId },
    });
    if (!deleted.count) throw new NotFoundException('Saved message not found');
  }

  async runTemplate(
    organizationId: string,
    userId: string,
    templateId: string,
    durationMinutes: number,
  ): Promise<GlobalAlert> {
    const row = await this.prisma.globalAlertTemplate.findFirst({
      where: { id: templateId, organizationId },
    });
    if (!row) throw new NotFoundException('Saved message not found');
    const attachments = Array.isArray(row.attachments)
      ? (row.attachments as GlobalAlertAttachment[])
      : [];
    return this.create(organizationId, userId, {
      kind: row.kind === 'notice' ? 'notice' : 'alert',
      title: row.title,
      bodyHtml: row.bodyHtml,
      dismissMode:
        row.dismissMode === 'locked' || row.dismissMode === 'publisher' ? row.dismissMode : 'self',
      durationMinutes,
      attachments,
      audience: {
        everyone: row.audienceAll,
        teamIds: row.teamIds,
        roleIds: row.roleIds,
        systemRoles: row.systemRoles.filter((role): role is UserRole =>
          TENANT_ROLES.includes(role as UserRole),
        ),
        userIds: row.userIds,
      },
    });
  }

  async create(
    organizationId: string,
    userId: string,
    input: CreateGlobalAlertPayload,
  ): Promise<GlobalAlert> {
    const parsed = createGlobalAlertPayloadSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid alert');
    }
    const bodyHtml = sanitizeAlertHtml(parsed.data.bodyHtml);
    if (plainText(bodyHtml).length < 1) {
      throw new BadRequestException('Write a message');
    }
    if (plainText(bodyHtml).length > 5000) {
      throw new BadRequestException('Message must be 5,000 characters or less');
    }
    const minutes = parsed.data.durationMinutes ?? 0;
    const now = new Date();
    const audience = await this.resolveAudience(organizationId, parsed.data.audience);
    const row = await this.prisma.globalAlert.create({
      data: {
        organizationId,
        kind: parsed.data.kind,
        title: parsed.data.title.trim(),
        bodyHtml,
        dismissMode: parsed.data.dismissMode,
        audienceAll: audience.audienceAll,
        teamIds: audience.teamIds,
        roleIds: audience.roleIds,
        systemRoles: audience.systemRoles,
        userIds: audience.userIds,
        endsAt: minutes > 0 ? new Date(now.getTime() + minutes * 60_000) : null,
        createdById: userId,
        attachments: parsed.data.attachments as GlobalAlertAttachment[],
      },
      include: { createdBy: { select: { id: true, name: true } } },
    });
    const dto = this.toDto(row, userId);
    this.publishAlert(organizationId);
    return dto;
  }

  async dismiss(organizationId: string, userId: string, alertId: string): Promise<void> {
    const alert = await this.requireOpen(organizationId, alertId);
    if (alert.dismissMode !== 'self') {
      throw new BadRequestException('This message cannot be closed on your own');
    }
    await this.prisma.globalAlertDismissal.upsert({
      where: { alertId_userId: { alertId, userId } },
      create: { alertId, userId },
      update: {},
    });
    this.publishAlert(organizationId, userId);
  }

  async endForEveryone(organizationId: string, alertId: string): Promise<void> {
    await this.requireOpen(organizationId, alertId);
    await this.prisma.globalAlert.update({
      where: { id: alertId },
      data: { endedAt: new Date() },
    });
    this.publishAlert(organizationId);
  }

  private publishAlert(organizationId: string, userId?: string) {
    this.alertBus.next({ organizationId, userId });
  }

  private async labelAudiences(
    organizationId: string,
    rows: Array<{
      audienceAll: boolean;
      teamIds: string[];
      roleIds: string[];
      systemRoles: string[];
      userIds: string[];
    }>,
  ): Promise<string[]> {
    const teamIds = [...new Set(rows.flatMap((row) => row.teamIds))];
    const roleIds = [...new Set(rows.flatMap((row) => row.roleIds))];
    const userIds = [...new Set(rows.flatMap((row) => row.userIds))];
    const [teams, roles, users] = await Promise.all([
      teamIds.length
        ? this.prisma.team.findMany({
            where: { organizationId, id: { in: teamIds } },
            select: { id: true, name: true },
          })
        : [],
      roleIds.length
        ? this.prisma.customRole.findMany({
            where: { organizationId, id: { in: roleIds } },
            select: { id: true, name: true },
          })
        : [],
      userIds.length
        ? this.prisma.user.findMany({
            where: { organizationId, id: { in: userIds } },
            select: { id: true, name: true },
          })
        : [],
    ]);
    const teamName = new Map(teams.map((row) => [row.id, row.name]));
    const roleName = new Map(roles.map((row) => [row.id, row.name]));
    const userName = new Map(users.map((row) => [row.id, row.name]));
    return rows.map((row) => audienceLabel(row, teamName, roleName, userName));
  }

  private toTemplate(
    row: {
      id: string;
      name: string;
      kind: string;
      title: string;
      bodyHtml: string;
      dismissMode: string;
      attachments: unknown;
      audienceAll: boolean;
      teamIds: string[];
      roleIds: string[];
      systemRoles: string[];
      userIds: string[];
      createdAt: Date;
    },
    audienceLabelText: string,
  ): GlobalAlertTemplate {
    const attachments = Array.isArray(row.attachments)
      ? (row.attachments as GlobalAlertAttachment[])
      : [];
    return {
      id: row.id,
      name: row.name,
      kind: row.kind === 'notice' ? 'notice' : 'alert',
      title: row.title,
      bodyHtml: row.bodyHtml,
      dismissMode:
        row.dismissMode === 'locked' || row.dismissMode === 'publisher' ? row.dismissMode : 'self',
      attachments,
      audience: {
        everyone: row.audienceAll,
        teamIds: row.teamIds,
        roleIds: row.roleIds,
        systemRoles: row.systemRoles.filter((role): role is UserRole =>
          TENANT_ROLES.includes(role as UserRole),
        ),
        userIds: row.userIds,
      },
      audienceLabel: audienceLabelText,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async resolveAudience(
    organizationId: string,
    input: CreateGlobalAlertPayload['audience'],
  ) {
    const teamIds = [...new Set(input?.teamIds ?? [])];
    const roleIds = [...new Set(input?.roleIds ?? [])];
    const userIds = [...new Set(input?.userIds ?? [])];
    const systemRoles = [
      ...new Set((input?.systemRoles ?? []).filter((role) => TENANT_ROLES.includes(role))),
    ];
    const everyone = input?.everyone !== false;
    if (everyone) {
      return { audienceAll: true, teamIds: [], roleIds: [], systemRoles: [], userIds: [] };
    }
    if (!teamIds.length && !roleIds.length && !systemRoles.length && !userIds.length) {
      throw new BadRequestException('Pick at least one team, role, or person');
    }
    const [teams, roles, users] = await Promise.all([
      teamIds.length
        ? this.prisma.team.findMany({
            where: { organizationId, id: { in: teamIds } },
            select: { id: true },
          })
        : [],
      roleIds.length
        ? this.prisma.customRole.findMany({
            where: { organizationId, id: { in: roleIds } },
            select: { id: true },
          })
        : [],
      userIds.length
        ? this.prisma.user.findMany({
            where: { organizationId, id: { in: userIds }, status: 'active' },
            select: { id: true },
          })
        : [],
    ]);
    if (teams.length !== teamIds.length || roles.length !== roleIds.length || users.length !== userIds.length) {
      throw new BadRequestException('One of the selected teams, roles, or people is not in this company');
    }
    return { audienceAll: false, teamIds, roleIds, systemRoles, userIds };
  }

  private async requireOpen(organizationId: string, alertId: string) {
    const alert = await this.prisma.globalAlert.findFirst({
      where: { id: alertId, organizationId, endedAt: null },
    });
    if (!alert) throw new NotFoundException('Alert not found');
    if (alert.endsAt && alert.endsAt.getTime() <= Date.now()) {
      throw new NotFoundException('Alert not found');
    }
    return alert;
  }

  private toDto(
    row: {
      id: string;
      kind: string;
      title: string;
      bodyHtml: string;
      dismissMode: string;
      endsAt: Date | null;
      createdAt: Date;
      createdById: string;
      attachments: unknown;
      createdBy: { id: string; name: string };
    },
    userId: string,
  ): GlobalAlert {
    const attachments = Array.isArray(row.attachments)
      ? (row.attachments as GlobalAlertAttachment[])
      : [];
    return {
      id: row.id,
      kind: row.kind === 'notice' ? 'notice' : 'alert',
      title: row.title,
      bodyHtml: row.bodyHtml,
      dismissMode:
        row.dismissMode === 'locked' || row.dismissMode === 'publisher'
          ? row.dismissMode
          : 'self',
      endsAt: row.endsAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      createdByName: row.createdBy.name,
      attachments,
      canEndForEveryone: row.createdById === userId,
    };
  }
}
