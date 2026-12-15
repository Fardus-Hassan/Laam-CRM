'use client';

import * as React from 'react';
import type {
  OrderStatusConfig,
  OrgRoutingConfig,
  OrgRoutingMode,
  OrgTeam,
  TenantUser,
} from '@laam/types';
import { Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { FormField } from '@/components/form/form-field';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { orderStatusConfigApi } from '@/features/orders/api/order-status-config-api';
import { ordersApi } from '@/features/orders/api/orders-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_GRID_GAP,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { cn } from '@/lib/utils';

type RuleDraft = {
  mode: OrgRoutingMode;
  teamIds: string[];
  assigneeUserId: string;
  /** Members turned off for auto-split within the selected teams. */
  disabledUserIds: string[];
};

type StatusRuleDraft = RuleDraft & { key: string; status: string };

let statusRuleSeq = 0;
function newStatusRuleKey() {
  statusRuleSeq += 1;
  return `rule-${statusRuleSeq}`;
}

function toStatusRuleDrafts(cfg: OrgRoutingConfig): StatusRuleDraft[] {
  return (cfg.statusRules ?? []).map((rule) => ({
    key: newStatusRuleKey(),
    status: rule.status,
    mode: rule.mode,
    teamIds: rule.teamIds ?? [],
    assigneeUserId: rule.assigneeUserId ?? '',
    disabledUserIds: rule.disabledUserIds ?? [],
  }));
}

function pruneDisabled(
  disabledUserIds: string[],
  members: TenantUser[],
): string[] {
  if (!disabledUserIds.length) return [];
  const allowed = new Set(members.map((m) => m.id));
  return disabledUserIds.filter((id) => allowed.has(id));
}

function ruleError(rule: RuleDraft, label: string): string | null {
  if (rule.mode === 'auto_split' && rule.teamIds.length === 0) {
    return `Select at least one team for ${label} auto split`;
  }
  if (rule.mode === 'specific_member' && !rule.assigneeUserId) {
    return `Select a member for ${label}`;
  }
  if (
    rule.mode === 'specific_member' &&
    rule.assigneeUserId &&
    rule.disabledUserIds.includes(rule.assigneeUserId)
  ) {
    return `Turn on the selected member for ${label}, or pick someone else`;
  }
  return null;
}

const MODE_OPTIONS = [
  { value: 'auto_split', label: 'Auto split selected teams' },
  { value: 'specific_member', label: 'Assign specific member' },
];

function usersInTeams(users: TenantUser[], teams: OrgTeam[], teamIds: string[]): TenantUser[] {
  if (!teamIds.length) return [];
  const ids = new Set<string>();
  for (const team of teams) {
    if (!teamIds.includes(team.id)) continue;
    ids.add(team.leaderUserId);
    for (const memberId of team.memberUserIds ?? []) ids.add(memberId);
  }
  return users.filter(
    (user) => ids.has(user.id) || (user.teamId != null && teamIds.includes(user.teamId)),
  );
}

function RoutingRuleCard({
  title,
  hint,
  poolHint = 'Website ingest uses this pool. Manual CRM orders default to the creator unless overridden on Create Order.',
  value,
  teams,
  users,
  employeeCodeByUserId,
  onChange,
  leading,
  action,
}: {
  title: string;
  hint: string;
  poolHint?: string;
  value: RuleDraft;
  teams: OrgTeam[];
  users: TenantUser[];
  employeeCodeByUserId: Map<string, string>;
  onChange: (next: RuleDraft) => void;
  leading?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const [memberQuery, setMemberQuery] = React.useState('');
  React.useEffect(() => {
    setMemberQuery('');
  }, [value.teamIds.join('|')]);
  const poolMembers = React.useMemo(
    () =>
      value.teamIds.length > 0 ? usersInTeams(users, teams, value.teamIds) : [],
    [teams, users, value.teamIds],
  );

  const filteredMembers = React.useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return poolMembers;
    return poolMembers.filter((user) => {
      const code = employeeCodeByUserId.get(user.id)?.toLowerCase() ?? '';
      return (
        user.name.toLowerCase().includes(q) ||
        (user.email?.toLowerCase().includes(q) ?? false) ||
        code.includes(q)
      );
    });
  }, [employeeCodeByUserId, memberQuery, poolMembers]);

  // Specific member = any active org user (no need to be on a selected team).
  // Auto-split assignee list stays limited to the team pool (minus disabled).
  const memberOptions = React.useMemo(() => {
    const source =
      value.mode === 'specific_member'
        ? users.filter((u) => u.status === 'active')
        : value.teamIds.length > 0
          ? poolMembers
          : users;
    return source
      .filter((user) => !value.disabledUserIds.includes(user.id))
      .map((user) => {
        const code = employeeCodeByUserId.get(user.id);
        return {
          value: user.id,
          label: [user.name, code, user.email].filter(Boolean).join(' · '),
        };
      });
  }, [
    employeeCodeByUserId,
    poolMembers,
    users,
    value.disabledUserIds,
    value.mode,
    value.teamIds.length,
  ]);

  function setTeamIds(nextTeamIds: string[]) {
    const nextMembers = usersInTeams(users, teams, nextTeamIds);
    const disabledUserIds = pruneDisabled(value.disabledUserIds, nextMembers);
    // Keep specific-member pick even if they are outside the new team pool.
    const assigneeStillValid =
      value.mode === 'specific_member'
        ? Boolean(
            value.assigneeUserId &&
              !disabledUserIds.includes(value.assigneeUserId) &&
              users.some((u) => u.id === value.assigneeUserId),
          )
        : Boolean(
            value.assigneeUserId &&
              nextMembers.some((m) => m.id === value.assigneeUserId) &&
              !disabledUserIds.includes(value.assigneeUserId),
          );
    onChange({
      ...value,
      teamIds: nextTeamIds,
      disabledUserIds,
      assigneeUserId: assigneeStillValid ? value.assigneeUserId : '',
    });
  }

  function setMemberEnabled(userId: string, enabled: boolean) {
    const disabledUserIds = enabled
      ? value.disabledUserIds.filter((id) => id !== userId)
      : [...new Set([...value.disabledUserIds, userId])];
    onChange({
      ...value,
      disabledUserIds,
      assigneeUserId:
        !enabled && value.assigneeUserId === userId ? '' : value.assigneeUserId,
    });
  }

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={cn(ORDER_SECTION_HEADER_CLASS, 'flex flex-row items-start gap-2')}>
        <div className="min-w-0 flex-1">
          <CardTitle className="text-sm">{title}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
        {action}
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'grid gap-3', ORDER_SECTION_GRID_GAP)}>
        {leading}
        <FormField label="Mode">
          <FormSearchSelect
            portal
            searchable={false}
            value={value.mode}
            onChange={(mode) =>
              onChange({
                ...value,
                mode: mode === 'specific_member' ? 'specific_member' : 'auto_split',
                assigneeUserId: mode === 'specific_member' ? value.assigneeUserId : '',
              })
            }
            options={MODE_OPTIONS}
          />
        </FormField>
        <FormField label="Team pool" hint={poolHint}>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
            {teams.map((team) => {
              const checked = value.teamIds.includes(team.id);
              return (
                <label
                  key={team.id}
                  className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/40"
                >
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={checked}
                    onChange={() =>
                      setTeamIds(
                        checked
                          ? value.teamIds.filter((id) => id !== team.id)
                          : [...value.teamIds, team.id],
                      )
                    }
                  />
                  <span>{team.name}</span>
                </label>
              );
            })}
            {teams.length === 0 ? (
              <p className="text-xs text-muted-foreground">No teams. Create them on the Users page.</p>
            ) : null}
          </div>
        </FormField>
        {value.teamIds.length > 0 ? (
          <FormField
            label="Members in pool"
            hint="Off members stay on the team but do not get auto-split orders from this rule. Search by name or employee ID."
          >
            <div className="space-y-2">
              <Input
                className="h-8"
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                placeholder="Search name or employee ID…"
                aria-label="Search members"
              />
              <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
                {filteredMembers.map((user) => {
                  const enabled = !value.disabledUserIds.includes(user.id);
                  const code = employeeCodeByUserId.get(user.id);
                  return (
                    <div
                      key={user.id}
                      className={cn(
                        'flex items-center justify-between gap-3 rounded px-1 py-1.5 text-sm hover:bg-muted/40',
                        !enabled && 'opacity-60',
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{user.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[code ? `ID ${code}` : null, user.email]
                            .filter(Boolean)
                            .join(' · ') || 'No employee ID linked'}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {enabled ? 'On' : 'Off'}
                        </span>
                        <Switch
                          checked={enabled}
                          onCheckedChange={(next) => setMemberEnabled(user.id, next)}
                          aria-label={`${enabled ? 'Turn off' : 'Turn on'} ${user.name}`}
                        />
                      </div>
                    </div>
                  );
                })}
                {poolMembers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No active members in the selected team(s).
                  </p>
                ) : filteredMembers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No members match “{memberQuery.trim()}”.
                  </p>
                ) : null}
              </div>
            </div>
          </FormField>
        ) : null}
        {value.mode === 'specific_member' ? (
          <FormField
            label="Default member"
            hint="Any active org member — they do not need to be on the team pool above."
          >
            <FormSearchSelect
              portal
              value={value.assigneeUserId}
              onChange={(assigneeUserId) => onChange({ ...value, assigneeUserId })}
              options={memberOptions}
              placeholder={
                memberOptions.length ? 'Search any member' : 'No active members'
              }
            />
          </FormField>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function AssignmentRoutingSettingsPage() {
  const [teams, setTeams] = React.useState<OrgTeam[]>([]);
  const [users, setUsers] = React.useState<TenantUser[]>([]);
  const [employeeCodeByUserId, setEmployeeCodeByUserId] = React.useState<
    Map<string, string>
  >(() => new Map());
  const [orderRouting, setOrderRouting] = React.useState<RuleDraft>({
    mode: 'auto_split',
    teamIds: [],
    assigneeUserId: '',
    disabledUserIds: [],
  });
  const [courierRouting, setCourierRouting] = React.useState<RuleDraft>({
    mode: 'auto_split',
    teamIds: [],
    assigneeUserId: '',
    disabledUserIds: [],
  });
  const [statusRules, setStatusRules] = React.useState<StatusRuleDraft[]>([]);
  const [statuses, setStatuses] = React.useState<OrderStatusConfig[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    void Promise.all([
      rbacApi.listTeams(''),
      rbacApi.listUsers(''),
      ordersApi.getRoutingConfig(),
      orderStatusConfigApi.list(),
      attendanceApi.listEmployeesPaged({ page: 1, pageSize: 200, status: 'active' }),
    ])
      .then(([orgTeams, orgUsers, cfg, orgStatuses, employeesPage]) => {
        if (cancelled) return;
        setTeams(orgTeams);
        setUsers(orgUsers.filter((user) => user.status === 'active'));
        const codes = new Map<string, string>();
        for (const emp of employeesPage.items) {
          const code = emp.employeeCode?.trim();
          if (emp.userId && code) codes.set(emp.userId, code);
        }
        setEmployeeCodeByUserId(codes);
        setStatuses((orgStatuses as OrderStatusConfig[]).filter((s) => s.slug));
        setStatusRules(toStatusRuleDrafts(cfg));
        setOrderRouting({
          mode: cfg.orderRouting.mode,
          teamIds: cfg.orderRouting.teamIds ?? [],
          assigneeUserId: cfg.orderRouting.assigneeUserId ?? '',
          disabledUserIds: cfg.orderRouting.disabledUserIds ?? [],
        });
        setCourierRouting({
          mode: cfg.courierRouting.mode,
          teamIds: cfg.courierRouting.teamIds ?? [],
          assigneeUserId: cfg.courierRouting.assigneeUserId ?? '',
          disabledUserIds: cfg.courierRouting.disabledUserIds ?? [],
        });
      })
      .catch((error) => {
        toast.error(error instanceof Error ? error.message : 'Could not load routing');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function statusLabel(slug: string): string {
    return statuses.find((s) => s.slug === slug)?.label || slug;
  }

  function updateStatusRule(key: string, patch: Partial<StatusRuleDraft>) {
    setStatusRules((rules) =>
      rules.map((rule) => (rule.key === key ? { ...rule, ...patch } : rule)),
    );
  }

  function addStatusRule() {
    const used = new Set(statusRules.map((r) => r.status));
    const firstFree = statuses.find((s) => !used.has(s.slug))?.slug ?? '';
    setStatusRules((rules) => [
      ...rules,
      {
        key: newStatusRuleKey(),
        status: firstFree,
        mode: 'auto_split',
        teamIds: [],
        assigneeUserId: '',
        disabledUserIds: [],
      },
    ]);
  }

  function autoSplitHasNoOneOn(rule: RuleDraft): boolean {
    if (rule.mode !== 'auto_split' || rule.teamIds.length === 0) return false;
    const members = usersInTeams(users, teams, rule.teamIds);
    return (
      members.length > 0 &&
      members.every((m) => rule.disabledUserIds.includes(m.id))
    );
  }

  async function handleSave() {
    if (orderRouting.mode === 'auto_split' && orderRouting.teamIds.length === 0) {
      toast.error('Select at least one sales team for auto split');
      return;
    }
    if (orderRouting.mode === 'specific_member' && !orderRouting.assigneeUserId) {
      toast.error('Select a default sales member');
      return;
    }
    if (autoSplitHasNoOneOn(orderRouting)) {
      toast.error('Keep at least one sales member on for auto split');
      return;
    }
    if (courierRouting.mode === 'auto_split' && courierRouting.teamIds.length === 0) {
      toast.error('Select at least one logistic team for auto split');
      return;
    }
    if (courierRouting.mode === 'specific_member' && !courierRouting.assigneeUserId) {
      toast.error('Select a default logistic member');
      return;
    }
    if (autoSplitHasNoOneOn(courierRouting)) {
      toast.error('Keep at least one logistic member on for auto split');
      return;
    }
    const orderMemberError = ruleError(orderRouting, 'sales');
    if (orderMemberError) {
      toast.error(orderMemberError);
      return;
    }
    const courierMemberError = ruleError(courierRouting, 'logistic');
    if (courierMemberError) {
      toast.error(courierMemberError);
      return;
    }
    const seenStatuses = new Set<string>();
    for (const rule of statusRules) {
      if (!rule.status) {
        toast.error('Pick a status for every status rule');
        return;
      }
      if (seenStatuses.has(rule.status)) {
        toast.error(`Only one rule per status (${statusLabel(rule.status)})`);
        return;
      }
      seenStatuses.add(rule.status);
      const error = ruleError(rule, statusLabel(rule.status));
      if (error) {
        toast.error(error);
        return;
      }
    }
    setSaving(true);
    try {
      const payload: Partial<OrgRoutingConfig> = {
        orderRouting: {
          mode: orderRouting.mode,
          teamIds: orderRouting.teamIds,
          disabledUserIds: orderRouting.disabledUserIds,
          // Empty string tells API to clear when auto_split (backend also
          // clears by mode). Keep specific member id only in that mode.
          assigneeUserId:
            orderRouting.mode === 'specific_member'
              ? orderRouting.assigneeUserId
              : '',
        },
        courierRouting: {
          mode: courierRouting.mode,
          teamIds: courierRouting.teamIds,
          disabledUserIds: courierRouting.disabledUserIds,
          assigneeUserId:
            courierRouting.mode === 'specific_member'
              ? courierRouting.assigneeUserId
              : '',
        },
        statusRules: statusRules.map((rule) => ({
          status: rule.status,
          mode: rule.mode,
          teamIds: rule.teamIds,
          disabledUserIds: rule.disabledUserIds,
          assigneeUserId:
            rule.mode === 'specific_member' ? rule.assigneeUserId : '',
        })),
      };
      const saved = await ordersApi.updateRoutingConfig(payload);
      setStatusRules(toStatusRuleDrafts(saved));
      setOrderRouting({
        mode: saved.orderRouting.mode,
        teamIds: saved.orderRouting.teamIds ?? [],
        assigneeUserId: saved.orderRouting.assigneeUserId ?? '',
        disabledUserIds: saved.orderRouting.disabledUserIds ?? [],
      });
      setCourierRouting({
        mode: saved.courierRouting.mode,
        teamIds: saved.courierRouting.teamIds ?? [],
        assigneeUserId: saved.courierRouting.assigneeUserId ?? '',
        disabledUserIds: saved.courierRouting.disabledUserIds ?? [],
      });
      toast.success('Assignment routing saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save routing');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageShell
      title="Assignment routing"
      description="Default sales assignment for website ingest and logistic assignment when booking Pathao/Carrybee. Warehouse can submit courier without Users access — they use the Logistic defaults below."
      breadcrumbs={[
        { label: 'Settings', href: '/dashboard/settings' },
        { label: 'Assignment routing' },
      ]}
    >
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className={ORDER_PAGE_GAP}>
          <RoutingRuleCard
            title="Sales (order KPI)"
            hint="Who gets website / Online Store orders at ingest. Confirm later freezes this person for order count and CS/US."
            value={orderRouting}
            teams={teams}
            users={users}
            employeeCodeByUserId={employeeCodeByUserId}
            onChange={setOrderRouting}
          />
          <RoutingRuleCard
            title="Logistic (courier KPI)"
            hint="Who gets the order at Pathao/Carrybee book (bulk Submit and single book). Set team pool once here so Warehouse can submit without picking teams each time. Return ratio uses this person, not sales."
            value={courierRouting}
            teams={teams}
            users={users}
            employeeCodeByUserId={employeeCodeByUserId}
            onChange={setCourierRouting}
          />
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Status-wise assignment</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  When an order without an agent enters a status (e.g. Incomplete), assign it
                  using that status&apos;s rule. Orders that already have an agent keep them.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addStatusRule}
                disabled={statusRules.length >= statuses.length}
              >
                <Plus className="size-4" />
                Add status rule
              </Button>
            </div>
            {statusRules.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                No status rules. Every status uses the defaults above.
              </p>
            ) : (
              statusRules.map((rule) => (
                <RoutingRuleCard
                  key={rule.key}
                  title={rule.status ? statusLabel(rule.status) : 'New status rule'}
                  hint="Sets the order agent when an unassigned order enters this status."
                  poolHint="Auto split picks the least-loaded active member of these teams."
                  value={rule}
                  teams={teams}
                  users={users}
                  employeeCodeByUserId={employeeCodeByUserId}
                  onChange={(next) => updateStatusRule(rule.key, next)}
                  leading={
                    <FormField label="Status">
                      <FormSearchSelect
                        portal
                        value={rule.status}
                        onChange={(status) => updateStatusRule(rule.key, { status })}
                        options={statuses
                          .filter(
                            (s) =>
                              s.slug === rule.status ||
                              !statusRules.some((r) => r.status === s.slug),
                          )
                          .map((s) => ({ value: s.slug, label: s.label || s.slug }))}
                        placeholder="Select status"
                      />
                    </FormField>
                  }
                  action={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground hover:text-destructive"
                      aria-label="Remove status rule"
                      onClick={() =>
                        setStatusRules((rules) => rules.filter((r) => r.key !== rule.key))
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  }
                />
              ))
            )}
          </div>
          <Can permission={['settings.manage', 'orders.assign']} match="any">
            <Button type="button" onClick={() => void handleSave()} disabled={saving}>
              <Save className="size-4" />
              {saving ? 'Saving…' : 'Save routing'}
            </Button>
          </Can>
        </div>
      )}
    </PageShell>
  );
}
