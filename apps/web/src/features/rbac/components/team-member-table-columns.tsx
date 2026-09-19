'use client';

import type { TenantUser } from '@laam/types';
import { Clock, Mail, Phone } from 'lucide-react';

import { Can } from '@/components/auth/can';
import type { CrmColumnDef } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/format';

const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'secondary'> = {
  active: 'success',
  invited: 'warning',
  suspended: 'secondary',
};

export type TeamMemberColumnContext = {
  roleLabel: (user: TenantUser) => string;
  teamLabel: (user: TenantUser) => string;
  onResendInvite: (userId: string) => void;
};

export function buildTeamMemberTableColumns(
  ctx: TeamMemberColumnContext,
): CrmColumnDef<TenantUser>[] {
  return [
    {
      id: 'name',
      accessorKey: 'name',
      header: 'Name',
      meta: { priority: 'primary', label: 'Name' },
      cell: ({ row }) => {
        const user = row.original;
        return (
          <div>
            <p className="text-sm font-medium">{user.name}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Mail className="size-3" />
              {user.email}
            </p>
            {user.phone ? (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Phone className="size-3" />
                {user.phone}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      id: 'role',
      header: 'Role',
      meta: { priority: 'primary', label: 'Role' },
      cell: ({ row }) => (
        <Badge variant="secondary" className="text-[10px]">
          {ctx.roleLabel(row.original)}
        </Badge>
      ),
    },
    {
      id: 'team',
      header: 'Team',
      meta: { priority: 'secondary', label: 'Team' },
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {ctx.teamLabel(row.original)}
        </span>
      ),
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: 'Status',
      meta: { priority: 'primary', label: 'Status' },
      cell: ({ row }) => (
        <Badge
          variant={STATUS_VARIANT[row.original.status ?? 'active']}
          className="text-[10px]"
        >
          {row.original.status ?? 'active'}
        </Badge>
      ),
    },
    {
      id: 'invitedBy',
      header: 'Invited by',
      meta: { priority: 'hidden-mobile', label: 'Invited by' },
      cell: ({ row }) => {
        const invitedBy = row.original.invitedBy;
        if (!invitedBy) return '—';
        return (
          <div>
            <p className="text-sm">{invitedBy.name}</p>
            {invitedBy.email ? (
              <p className="text-xs text-muted-foreground">{invitedBy.email}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      id: 'lastSeen',
      accessorKey: 'lastSeenAt',
      header: 'Last seen',
      meta: { priority: 'secondary', label: 'Last seen' },
      cell: ({ row }) => {
        const at = row.original.lastSeenAt;
        if (!at) return '—';
        return (
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <Clock className="size-3" />
            {formatDate(at)}
          </span>
        );
      },
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { priority: 'primary', label: 'Actions', align: 'middle' },
      size: 96,
      cell: ({ row }) => {
        if (row.original.status !== 'invited') return null;
        return (
          <Can permission={['users.manage', 'users.invite']}>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => ctx.onResendInvite(row.original.id)}
            >
              Resend
            </Button>
          </Can>
        );
      },
    },
  ];
}
