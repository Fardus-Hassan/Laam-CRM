'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  CreateTenantUserRequest,
  OrgTeam,
  TenantUser,
} from '@laam/types';
import { ROLE_LABELS } from '@laam/types';
import {
  Plus,
  Search,
  Users,
  UsersRound,
} from 'lucide-react';
import { toast } from 'sonner';

import { FormSearchSelect } from '@/components/form/form-search-select';
import { CrmDataTable, useClientPagedRows } from '@/components/data-table';
import { CRM_PAGE_SIZE_OPTIONS } from '@/components/data-table/page-size-options';
import { InviteUserDialog } from '@/features/rbac/components/invite-user-dialog';
import { TeamsAdminPanel } from '@/features/rbac/components/teams-admin-panel';
import { buildTeamMemberTableColumns } from '@/features/rbac/components/team-member-table-columns';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { Can } from '@/components/auth/can';
import { CrmSummaryStrip } from '@/features/crm/components/crm-summary-strip';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function roleLabelForUser(user: TenantUser, roles: { id: string; name: string }[]) {
  if (user.customRoleId) {
    const custom = roles.find((role) => role.id === user.customRoleId);
    if (custom) {
      return custom.name;
    }
  }
  return ROLE_LABELS[user.systemRole] ?? user.systemRole;
}

export function TeamAdminShell() {
  const searchParams = useSearchParams();
  const focusMembers = searchParams.get('view') === 'team';

  const { organization, user: sessionUser } = useAuth();
  const organizationId = organization?.id;

  const [users, setUsers] = React.useState<TenantUser[]>([]);
  const [teams, setTeams] = React.useState<OrgTeam[]>([]);
  const [roles, setRoles] = React.useState<Awaited<ReturnType<typeof rbacApi.listRoles>>>([]);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [search, setSearch] = React.useState('');
  const [teamFilter, setTeamFilter] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [bulkRoleId, setBulkRoleId] = React.useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [tab, setTab] = React.useState<'members' | 'teams'>(
    focusMembers ? 'members' : 'members',
  );

  const refresh = React.useCallback(async () => {
    if (!organizationId) return;
    const [nextUsers, nextRoles, nextTeams] = await Promise.all([
      rbacApi.listUsers(organizationId),
      rbacApi.listRoles(organizationId),
      rbacApi.listTeams(organizationId),
    ]);
    setUsers(nextUsers);
    setRoles(nextRoles);
    setTeams(nextTeams);
    setSelectedIds((current) => current.filter((id) => nextUsers.some((user) => user.id === id)));
  }, [organizationId]);

  function teamName(teamId?: string) {
    if (!teamId) return '—';
    return teams.find((t) => t.id === teamId)?.name ?? '—';
  }

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    if (focusMembers) {
      setTab('members');
    }
  }, [focusMembers]);

  const filtered = users.filter((user) => {
    if (teamFilter && user.teamId !== teamFilter) {
      return false;
    }
    if (roleFilter === '__none__') {
      if (user.customRoleId) {
        return false;
      }
    } else if (roleFilter && user.customRoleId !== roleFilter) {
      return false;
    }
    if (statusFilter && user.status !== statusFilter) {
      return false;
    }
    if (!search) {
      return true;
    }
    const query = search.toLowerCase();
    return (
      user.name.toLowerCase().includes(query) ||
      user.email.toLowerCase().includes(query)
    );
  });

  const filterKey = `${search}|${teamFilter}|${roleFilter}|${statusFilter}`;
  const {
    page,
    pageSize,
    pageRows,
    total: pageTotal,
    pageSizeOptions,
    setPage,
    setPageSize,
    showPagination,
  } = useClientPagedRows(filtered, {
    initialPageSize: 25,
    resetKey: filterKey,
  });

  const activeCount = users.filter((user) => user.status === 'active').length;

  const selectionState = React.useMemo(
    () => ({
      selectedIds: new Set(selectedIds),
      onChange: (ids: Set<string>) => setSelectedIds([...ids]),
    }),
    [selectedIds],
  );

  const handleResendInvite = React.useCallback(
    async (userId: string) => {
      if (!organizationId) return;
      try {
        const user = await rbacApi.resendInvite(organizationId, userId);
        toast.success(`Invite resent to ${user.email}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to resend invite');
      }
    },
    [organizationId],
  );

  const memberColumns = React.useMemo(
    () =>
      buildTeamMemberTableColumns({
        roleLabel: (user) => roleLabelForUser(user, roles),
        teamLabel: (user) => {
          const name = teamName(user.teamId);
          const isLeader =
            Boolean(user.teamId) &&
            teams.find((t) => t.id === user.teamId)?.leaderUserId === user.id;
          return isLeader ? `${name} (leader)` : name;
        },
        onResendInvite: (userId) => void handleResendInvite(userId),
      }),
    [roles, teams, handleResendInvite],
  );

  async function handleInvite(input: CreateTenantUserRequest) {
    if (!organizationId) return;
    const created = await rbacApi.createUser(organizationId, input);
    await refresh();
    toast.success(`Invited ${created.name}`);
  }

  async function handleBulk(action: 'suspend' | 'activate' | 'delete' | 'set_role') {
    if (!organizationId || !selectedIds.length) {
      return;
    }
    if (action === 'set_role' && !bulkRoleId) {
      toast.error('Select a role to transfer');
      return;
    }
    try {
      const result = await rbacApi.bulkUsers(organizationId, {
        userIds: selectedIds,
        action,
        customRoleId: action === 'set_role' ? bulkRoleId : undefined,
      });
      toast.success(`Updated ${result.processed} user(s)`);
      setSelectedIds([]);
      setDeleteConfirmOpen(false);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Bulk action failed');
    }
  }

  if (!organizationId) {
    return <p className="text-sm text-muted-foreground">Organization not loaded.</p>;
  }

  return (
    <>
      <div className={ORDER_PAGE_GAP}>
        <p className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
          <strong className="font-medium text-foreground">Users = CRM access.</strong>{' '}
          Hire people from{' '}
          <Link href="/dashboard/hr/employees" className="font-medium text-primary hover:underline">
            Employees
          </Link>{' '}
          (master directory). Here you manage roles, teams, and login status. Quick invite still
          creates a minimal employee profile automatically.{' '}
          <Link href="/dashboard/settings/roles" className="font-medium text-primary hover:underline">
            Manage roles
          </Link>
        </p>

        <CrmSummaryStrip
          items={[
            { id: 'total', label: 'Users', value: String(users.length) },
            { id: 'active', label: 'Active', value: String(activeCount) },
            { id: 'invited', label: 'Invited', value: String(users.filter((u) => u.status === 'invited').length) },
            { id: 'teams', label: 'Teams', value: String(teams.length) },
          ]}
          className="sm:grid-cols-2 lg:grid-cols-4"
        />

        <div className="flex gap-1 rounded-lg border bg-muted/30 p-1">
          <button
            type="button"
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium sm:flex-none',
              tab === 'members' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => setTab('members')}
          >
            <Users className="size-3.5" />
            Users
          </button>
          <button
            type="button"
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium sm:flex-none',
              tab === 'teams' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => setTab('teams')}
          >
            <UsersRound className="size-3.5" />
            Teams
          </button>
        </div>

        {tab === 'teams' ? (
          <TeamsAdminPanel
            organizationId={organizationId}
            users={users}
            teams={teams}
            roles={roles}
            onChanged={refresh}
          />
        ) : null}

        {tab === 'members' ? (
          <>
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader
                className={cn(ORDER_SECTION_HEADER_CLASS, 'flex-row items-center justify-between gap-3')}
              >
                <div className="flex items-center gap-2">
                  <Users className="size-4 text-primary" />
                  <CardTitle className="text-sm">Users</CardTitle>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {selectedIds.length > 0 ? (
                    <>
                      <div className="w-44">
                        <FormSearchSelect
                          value={bulkRoleId}
                          onChange={setBulkRoleId}
                          placeholder="Change role…"
                          searchPlaceholder="Search roles…"
                          options={[
                            { value: '', label: 'Change role…' },
                            ...roles
                              .filter((role) => !role.isSystem)
                              .map((role) => ({ value: role.id, label: role.name })),
                          ]}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!bulkRoleId}
                        onClick={() => void handleBulk('set_role')}
                      >
                        Transfer role
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleBulk('suspend')}
                      >
                        Suspend
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleBulk('activate')}
                      >
                        Activate
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => setDeleteConfirmOpen(true)}
                      >
                        Delete
                      </Button>
                    </>
                  ) : null}
                  <Button type="button" size="sm" variant="outline" asChild>
                    <Link href="/dashboard/hr/employees">
                      <UsersRound className="size-4" />
                      Add person
                    </Link>
                  </Button>
                  <Can permission={['users.manage', 'users.invite']}>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>
                      <Plus className="size-4" />
                      Quick invite
                    </Button>
                  </Can>
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
                <div className="flex flex-wrap gap-3">
                  <div className="relative min-w-[200px] max-w-sm flex-1">
                    <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm"
                      placeholder="Search by name or email…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <div className="w-44">
                    <FormSearchSelect
                      value={teamFilter}
                      onChange={setTeamFilter}
                      placeholder="All teams"
                      searchPlaceholder="Search teams…"
                      options={[
                        { value: '', label: 'All teams' },
                        ...teams.map((team) => ({ value: team.id, label: team.name })),
                      ]}
                    />
                  </div>
                  <div className="w-44">
                    <FormSearchSelect
                      value={roleFilter}
                      onChange={setRoleFilter}
                      placeholder="All roles"
                      searchPlaceholder="Search roles…"
                      options={[
                        { value: '', label: 'All roles' },
                        { value: '__none__', label: 'No custom role' },
                        ...roles.map((role) => ({ value: role.id, label: role.name })),
                      ]}
                    />
                  </div>
                  <div className="w-40">
                    <FormSearchSelect
                      value={statusFilter}
                      onChange={setStatusFilter}
                      placeholder="All statuses"
                      searchable={false}
                      options={[
                        { value: '', label: 'All statuses' },
                        { value: 'active', label: 'Active' },
                        { value: 'invited', label: 'Invited' },
                        { value: 'suspended', label: 'Suspended' },
                      ]}
                    />
                  </div>
                </div>
                <CrmDataTable
                  columns={memberColumns}
                  data={pageRows}
                  getRowId={(row) => row.id}
                  emptyMessage="No users match this filter."
                  minTableWidth={960}
                  density="compact"
                  entityLabel="users"
                  selection={selectionState}
                  showToolbar={false}
                  page={page}
                  pageSize={pageSize}
                  total={pageTotal}
                  pageSizeOptions={pageSizeOptions.length ? pageSizeOptions : [...CRM_PAGE_SIZE_OPTIONS]}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  showPagination={showPagination}
                />
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>

      <InviteUserDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        roles={roles}
        onSubmit={handleInvite}
      />

      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete selected users</DialogTitle>
            <DialogDescription>
              Only invited users who never logged in can be permanently deleted. Active users should
              be suspended instead. You cannot delete yourself ({sessionUser?.email}).
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-sm text-muted-foreground">
              {selectedIds.length} user(s) selected.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteConfirmOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => void handleBulk('delete')}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
