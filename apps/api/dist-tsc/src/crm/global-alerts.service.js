"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GlobalAlertsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const rxjs_1 = require("rxjs");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const TENANT_ROLES = [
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
function sanitizeAlertHtml(raw) {
    const withoutDanger = raw
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '');
    return withoutDanger.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (tag, name, attrs) => {
        const tagName = name.toLowerCase();
        if (!ALLOWED_TAGS.has(tagName))
            return '';
        if (tag.startsWith('</'))
            return `</${tagName}>`;
        if (tagName === 'br')
            return '<br>';
        if (tagName === 'a') {
            const href = attrs.match(/href\s*=\s*"(https?:\/\/[^"]+)"/i)?.[1];
            if (!href)
                return '<a>';
            return `<a href="${href}" target="_blank" rel="noopener noreferrer">`;
        }
        if (tagName === 'font') {
            const size = attrs.match(/\bsize\s*=\s*"([1-7])"/i)?.[1];
            return size ? `<font size="${size}">` : '<font>';
        }
        const align = attrs.match(/text-align:\s*(left|center|right)/i)?.[1]?.toLowerCase() ??
            attrs.match(/\balign\s*=\s*"(left|center|right)"/i)?.[1]?.toLowerCase();
        if (align && (tagName === 'p' || tagName === 'div' || tagName === 'h2' || tagName === 'h3')) {
            return `<${tagName} style="text-align:${align}">`;
        }
        return `<${tagName}>`;
    });
}
function audienceLabel(row, teamName, roleName, userName) {
    if (row.audienceAll)
        return 'Everyone';
    const names = [
        ...row.teamIds.map((id) => teamName.get(id) ?? 'Team'),
        ...row.roleIds.map((id) => roleName.get(id) ?? 'Role'),
        ...row.systemRoles.map((role) => types_1.ROLE_LABELS[role] ?? role),
        ...row.userIds.map((id) => userName.get(id) ?? 'Person'),
    ];
    if (names.length <= 4)
        return names.join(', ');
    return `${names.slice(0, 3).join(', ')}, and ${names.length - 3} more`;
}
function plainText(html) {
    return html
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
let GlobalAlertsService = class GlobalAlertsService {
    constructor(prisma) {
        this.prisma = prisma;
        this.alertBus = new rxjs_1.Subject();
    }
    /** Live modal updates for everyone signed in. Same style as the notification bell. */
    watchActive(organizationId, userId) {
        return new rxjs_1.Observable((subscriber) => {
            let active = true;
            const send = (payload) => {
                if (!active)
                    return;
                subscriber.next({ data: payload });
            };
            const push = () => {
                void this.activeForUser(organizationId, userId)
                    .then((alert) => send({ type: 'alert', alert }))
                    .catch(() => undefined);
            };
            push();
            const sub = (0, rxjs_1.merge)(this.alertBus.pipe((0, rxjs_1.filter)((event) => event.organizationId === organizationId &&
                (!event.userId || event.userId === userId)), (0, rxjs_1.map)(() => 'refresh')), (0, rxjs_1.interval)(25_000).pipe((0, rxjs_1.map)(() => 'ping'))).subscribe((kind) => {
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
    async activeForUser(organizationId, userId) {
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
        if (!viewer)
            return null;
        const teamIds = [...new Set([viewer.teamId, ...viewer.ledTeams.map((team) => team.id)].filter(Boolean))];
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
        if (!rows.length)
            return null;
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
    async audienceOptions(organizationId) {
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
            systemRoles: TENANT_ROLES.map((id) => ({ id, name: types_1.ROLE_LABELS[id] })),
            members,
        };
    }
    async listOpen(organizationId) {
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
            dismissMode: row.dismissMode === 'locked' || row.dismissMode === 'publisher' ? row.dismissMode : 'self',
            endsAt: row.endsAt?.toISOString() ?? null,
            createdAt: row.createdAt.toISOString(),
            createdByName: row.createdBy.name,
            audienceLabel: audienceLabel(row, teamName, roleName, userName),
        }));
    }
    async listTemplates(organizationId) {
        const rows = await this.prisma.globalAlertTemplate.findMany({
            where: { organizationId },
            orderBy: { name: 'asc' },
            take: 40,
        });
        const labeled = await this.labelAudiences(organizationId, rows);
        return rows.map((row, index) => this.toTemplate(row, labeled[index] ?? 'Everyone'));
    }
    async saveTemplate(organizationId, userId, input) {
        const parsed = types_1.saveGlobalAlertTemplateSchema.safeParse(input);
        if (!parsed.success) {
            throw new common_1.BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid saved message');
        }
        const bodyHtml = sanitizeAlertHtml(parsed.data.bodyHtml);
        if (plainText(bodyHtml).length < 1) {
            throw new common_1.BadRequestException('Write a message');
        }
        if (plainText(bodyHtml).length > 5000) {
            throw new common_1.BadRequestException('Message must be 5,000 characters or less');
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
            attachments: parsed.data.attachments,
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
                throw new common_1.BadRequestException('You can save up to 40 messages');
            }
        }
        const [label] = await this.labelAudiences(organizationId, [row]);
        return this.toTemplate(row, label ?? 'Everyone');
    }
    async deleteTemplate(organizationId, templateId) {
        const deleted = await this.prisma.globalAlertTemplate.deleteMany({
            where: { id: templateId, organizationId },
        });
        if (!deleted.count)
            throw new common_1.NotFoundException('Saved message not found');
    }
    async runTemplate(organizationId, userId, templateId, durationMinutes) {
        const row = await this.prisma.globalAlertTemplate.findFirst({
            where: { id: templateId, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Saved message not found');
        const attachments = Array.isArray(row.attachments)
            ? row.attachments
            : [];
        return this.create(organizationId, userId, {
            kind: row.kind === 'notice' ? 'notice' : 'alert',
            title: row.title,
            bodyHtml: row.bodyHtml,
            dismissMode: row.dismissMode === 'locked' || row.dismissMode === 'publisher' ? row.dismissMode : 'self',
            durationMinutes,
            attachments,
            audience: {
                everyone: row.audienceAll,
                teamIds: row.teamIds,
                roleIds: row.roleIds,
                systemRoles: row.systemRoles.filter((role) => TENANT_ROLES.includes(role)),
                userIds: row.userIds,
            },
        });
    }
    async create(organizationId, userId, input) {
        const parsed = types_1.createGlobalAlertPayloadSchema.safeParse(input);
        if (!parsed.success) {
            throw new common_1.BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid alert');
        }
        const bodyHtml = sanitizeAlertHtml(parsed.data.bodyHtml);
        if (plainText(bodyHtml).length < 1) {
            throw new common_1.BadRequestException('Write a message');
        }
        if (plainText(bodyHtml).length > 5000) {
            throw new common_1.BadRequestException('Message must be 5,000 characters or less');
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
                attachments: parsed.data.attachments,
            },
            include: { createdBy: { select: { id: true, name: true } } },
        });
        const dto = this.toDto(row, userId);
        this.publishAlert(organizationId);
        return dto;
    }
    async dismiss(organizationId, userId, alertId) {
        const alert = await this.requireOpen(organizationId, alertId);
        if (alert.dismissMode !== 'self') {
            throw new common_1.BadRequestException('This message cannot be closed on your own');
        }
        await this.prisma.globalAlertDismissal.upsert({
            where: { alertId_userId: { alertId, userId } },
            create: { alertId, userId },
            update: {},
        });
        this.publishAlert(organizationId, userId);
    }
    async endForEveryone(organizationId, alertId) {
        await this.requireOpen(organizationId, alertId);
        await this.prisma.globalAlert.update({
            where: { id: alertId },
            data: { endedAt: new Date() },
        });
        this.publishAlert(organizationId);
    }
    publishAlert(organizationId, userId) {
        this.alertBus.next({ organizationId, userId });
    }
    async labelAudiences(organizationId, rows) {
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
    toTemplate(row, audienceLabelText) {
        const attachments = Array.isArray(row.attachments)
            ? row.attachments
            : [];
        return {
            id: row.id,
            name: row.name,
            kind: row.kind === 'notice' ? 'notice' : 'alert',
            title: row.title,
            bodyHtml: row.bodyHtml,
            dismissMode: row.dismissMode === 'locked' || row.dismissMode === 'publisher' ? row.dismissMode : 'self',
            attachments,
            audience: {
                everyone: row.audienceAll,
                teamIds: row.teamIds,
                roleIds: row.roleIds,
                systemRoles: row.systemRoles.filter((role) => TENANT_ROLES.includes(role)),
                userIds: row.userIds,
            },
            audienceLabel: audienceLabelText,
            createdAt: row.createdAt.toISOString(),
        };
    }
    async resolveAudience(organizationId, input) {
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
            throw new common_1.BadRequestException('Pick at least one team, role, or person');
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
            throw new common_1.BadRequestException('One of the selected teams, roles, or people is not in this company');
        }
        return { audienceAll: false, teamIds, roleIds, systemRoles, userIds };
    }
    async requireOpen(organizationId, alertId) {
        const alert = await this.prisma.globalAlert.findFirst({
            where: { id: alertId, organizationId, endedAt: null },
        });
        if (!alert)
            throw new common_1.NotFoundException('Alert not found');
        if (alert.endsAt && alert.endsAt.getTime() <= Date.now()) {
            throw new common_1.NotFoundException('Alert not found');
        }
        return alert;
    }
    toDto(row, userId) {
        const attachments = Array.isArray(row.attachments)
            ? row.attachments
            : [];
        return {
            id: row.id,
            kind: row.kind === 'notice' ? 'notice' : 'alert',
            title: row.title,
            bodyHtml: row.bodyHtml,
            dismissMode: row.dismissMode === 'locked' || row.dismissMode === 'publisher'
                ? row.dismissMode
                : 'self',
            endsAt: row.endsAt?.toISOString() ?? null,
            createdAt: row.createdAt.toISOString(),
            createdByName: row.createdBy.name,
            attachments,
            canEndForEveryone: row.createdById === userId,
        };
    }
};
exports.GlobalAlertsService = GlobalAlertsService;
exports.GlobalAlertsService = GlobalAlertsService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], GlobalAlertsService);
