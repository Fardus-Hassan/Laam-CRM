'use client';

import * as React from 'react';
import type { CustomerStatus, OrgTeam, TenantUser } from '@laam/types';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { CustomerBulkActionId } from '@/features/customers/config/customer-bulk-actions';
import { useCustomerMutations } from '@/features/customers/hooks/use-customer-mutations';
import { followupsApi } from '@/features/followups/api/followups-api';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { orgCustomerStatusesApi } from '@/features/settings/api/org-customer-statuses-api';

type CustomerBulkModalState =
  | { type: 'note'; customerIds: string[] }
  | { type: 'followup'; customerIds: string[] }
  | { type: 'transfer'; customerIds: string[] }
  | { type: 'sms'; customerIds: string[] }
  | { type: 'status'; customerIds: string[] }
  | null;

export function bulkActionToModal(
  actionId: CustomerBulkActionId,
  customerIds: string[],
): CustomerBulkModalState {
  if (actionId === 'add_note') return { type: 'note', customerIds };
  if (actionId === 'set_followup' || actionId === 'auto_followup') return { type: 'followup', customerIds };
  if (actionId === 'transfer') return { type: 'transfer', customerIds };
  if (actionId === 'send_sms') return { type: 'sms', customerIds };
  if (actionId === 'set_status') return { type: 'status', customerIds };
  return null;
}

type CustomerBulkModalsProps = {
  state: CustomerBulkModalState;
  onClose: () => void;
  onSuccess?: () => void;
};

export function CustomerBulkModals({ state, onClose, onSuccess }: CustomerBulkModalsProps) {
  const { bulkAction, isLoading } = useCustomerMutations();
  const [note, setNote] = React.useState('');
  const [followUpDate, setFollowUpDate] = React.useState('');
  const [smsMessage, setSmsMessage] = React.useState('');
  const [statusValue, setStatusValue] = React.useState('');
  const [statusOptions, setStatusOptions] = React.useState<Array<{ id: string; label: string }>>([]);

  const [transferMode, setTransferMode] = React.useState<'auto_split' | 'members'>('members');
  const [transferTeamIds, setTransferTeamIds] = React.useState<string[]>([]);
  const [transferMemberIds, setTransferMemberIds] = React.useState<string[]>([]);
  const [transferMemberQuery, setTransferMemberQuery] = React.useState('');
  const [teamUsers, setTeamUsers] = React.useState<TenantUser[]>([]);
  const [teams, setTeams] = React.useState<OrgTeam[]>([]);

  React.useEffect(() => {
    if (state?.type === 'transfer') {
      setTransferMode('members');
      setTransferTeamIds([]);
      setTransferMemberIds([]);
      setTransferMemberQuery('');
    }
  }, [state]);

  React.useEffect(() => {
    if (state?.type !== 'status') return;
    setStatusValue('');
    let cancelled = false;
    void orgCustomerStatusesApi
      .list()
      .then((rows) => {
        if (cancelled) return;
        setStatusOptions(
          rows
            .filter((row) => row.isActive)
            .map((row) => ({ id: row.slug, label: row.label })),
        );
      })
      .catch(() => {
        if (!cancelled) setStatusOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [state?.type]);

  React.useEffect(() => {
    if (state?.type !== 'transfer') return;
    let cancelled = false;
    void Promise.all([rbacApi.listTeams(''), rbacApi.listUsers('')])
      .then(([orgTeams, users]) => {
        if (cancelled) return;
        setTeams(orgTeams);
        setTeamUsers(users.filter((u) => u.status === 'active'));
      })
      .catch(() => {
        if (cancelled) return;
        setTeams([]);
        setTeamUsers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [state?.type]);

  const transferTeamMembers = React.useMemo(() => {
    if (transferTeamIds.length === 0) return [];
    return teamUsers.filter((u) => u.teamId && transferTeamIds.includes(u.teamId));
  }, [teamUsers, transferTeamIds]);

  const transferFilteredMembers = React.useMemo(() => {
    const q = transferMemberQuery.trim().toLowerCase();
    const list = [...teamUsers].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return list;
    return list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.email?.toLowerCase().includes(q) ?? false),
    );
  }, [teamUsers, transferMemberQuery]);

  const transferPreview = React.useMemo(() => {
    const customerCount = state?.type === 'transfer' ? state.customerIds.length : 0;
    const memberCount =
      transferMode === 'auto_split' ? transferTeamMembers.length : transferMemberIds.length;
    if (customerCount === 0 || memberCount === 0) return null;
    const base = Math.floor(customerCount / memberCount);
    const rem = customerCount % memberCount;
    if (memberCount === 1) {
      return `${customerCount} customer${customerCount === 1 ? '' : 's'} → 1 member`;
    }
    if (rem === 0) {
      return `${customerCount} customers → ~${base} each across ${memberCount} members`;
    }
    return `${customerCount} customers → ${base}–${base + 1} each across ${memberCount} members (equal split)`;
  }, [state, transferMode, transferTeamMembers.length, transferMemberIds.length]);

  if (!state) return null;

  async function handleNote() {
    if (state?.type !== 'note' || !note.trim()) {
      toast.error('Enter a note');
      return;
    }
    await bulkAction({ customerIds: state.customerIds, note: note.trim() });
    onSuccess?.();
    onClose();
  }

  async function handleFollowUp() {
    if (state?.type !== 'followup' || !followUpDate) {
      toast.error('Select a follow-up date');
      return;
    }
    let ok = 0;
    let failed = 0;
    for (const customerId of state.customerIds) {
      try {
        await followupsApi.createFollowup({
          customerId,
          scheduleDate: followUpDate,
          note: `Bulk follow-up due: ${followUpDate}`,
        });
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    if (ok) toast.success(`Created ${ok} follow-up(s)`);
    if (failed) toast.error(`${failed} follow-up(s) failed`);
    onSuccess?.();
    onClose();
  }

  async function handleTransferSubmit() {
    if (state?.type !== 'transfer') return;

    let selected: TenantUser[] = [];
    if (transferMode === 'auto_split') {
      if (transferTeamIds.length === 0) {
        toast.error('Select at least one team');
        return;
      }
      selected = transferTeamMembers;
      if (selected.length === 0) {
        toast.error('Selected team(s) have no active members');
        return;
      }
    } else {
      if (transferMemberIds.length === 0) {
        toast.error('Select at least one member');
        return;
      }
      selected = teamUsers.filter((u) => transferMemberIds.includes(u.id));
      if (selected.length === 0) {
        toast.error('Select at least one member');
        return;
      }
    }

    const assignedAgentNames = selected.map((u) => u.name.trim()).filter(Boolean);
    const assignedUserIds = selected.map((u) => u.id).filter(Boolean);
    if (assignedAgentNames.length === 0 || assignedUserIds.length === 0) {
      toast.error('Select at least one member');
      return;
    }

    if (state.customerIds.length > 1) onClose();
    await bulkAction({
      customerIds: state.customerIds,
      assignedAgentNames,
      assignedUserIds,
      assignedAgentName:
        assignedAgentNames.length === 1 ? assignedAgentNames[0] : undefined,
    });
    onSuccess?.();
    onClose();
  }

  function handleSms() {
    if (state?.type !== 'sms') return;
    toast.message('Open SMS from customer detail or Marketing campaigns to send live messages.');
    onClose();
  }

  async function handleStatus() {
    if (state?.type !== 'status' || !statusValue) {
      toast.error('Select a status');
      return;
    }
    await bulkAction({ customerIds: state.customerIds, status: statusValue });
    onSuccess?.();
    onClose();
  }

  return (
    <>
      <Dialog open={state.type === 'note'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add note — {state.type === 'note' ? state.customerIds.length : 0} customers</DialogTitle>
          </DialogHeader>
          <FormField label="Note">
            <FormTextarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" disabled={isLoading} onClick={() => void handleNote()}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={state.type === 'status'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Set status — {state.type === 'status' ? state.customerIds.length : 0}{' '}
              {state.type === 'status' && state.customerIds.length === 1 ? 'customer' : 'customers'}
            </DialogTitle>
          </DialogHeader>
          <FormField label="Status">
            <FormSearchSelect
              value={statusValue}
              onChange={setStatusValue}
              options={statusOptions.map((option) => ({
                value: option.id,
                label: option.label,
              }))}
              placeholder={statusOptions.length ? 'Select status' : 'No statuses yet'}
              searchPlaceholder="Search status…"
              searchable
              portal
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isLoading || !statusValue}
              onClick={() => void handleStatus()}
            >
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={state.type === 'followup'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set follow-up</DialogTitle>
          </DialogHeader>
          <FormField label="Follow-up date">
            <input
              type="date"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" disabled={isLoading} onClick={() => void handleFollowUp()}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={state.type === 'transfer'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Assign to {state.type === 'transfer' ? state.customerIds.length : 0} customer
              {state.type === 'transfer' && state.customerIds.length === 1 ? '' : 's'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <FormField label="How to assign">
              <FormSearchSelect
                value={transferMode}
                onChange={(v) => setTransferMode(v === 'auto_split' ? 'auto_split' : 'members')}
                searchable={false}
                options={[
                  { value: 'members', label: 'Select members (equal split)' },
                  { value: 'auto_split', label: 'Auto split by team' },
                ]}
              />
            </FormField>

            {transferMode === 'auto_split' ? (
              <FormField label="Teams" required>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
                  {teams.map((team) => {
                    const checked = transferTeamIds.includes(team.id);
                    const count = teamUsers.filter((u) => u.teamId === team.id).length;
                    return (
                      <label
                        key={team.id}
                        className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-sm hover:bg-muted/50"
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={checked}
                          onChange={() =>
                            setTransferTeamIds((current) =>
                              checked
                                ? current.filter((id) => id !== team.id)
                                : [...current, team.id],
                            )
                          }
                        />
                        <span className="min-w-0 flex-1 truncate">{team.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {count} member{count === 1 ? '' : 's'}
                        </span>
                      </label>
                    );
                  })}
                  {teams.length === 0 ? (
                    <p className="px-1 py-2 text-xs text-muted-foreground">
                      No teams yet. Create teams in Settings → Users / Teams.
                    </p>
                  ) : null}
                </div>
              </FormField>
            ) : (
              <FormField label="Members" required>
                <div className="space-y-2 rounded-md border p-2">
                  <FormInput
                    value={transferMemberQuery}
                    onChange={(e) => setTransferMemberQuery(e.target.value)}
                    placeholder="Search by name or email"
                    className="h-8"
                  />
                  <div className="flex items-center justify-between gap-2 px-0.5 text-xs text-muted-foreground">
                    <span>
                      {transferMemberIds.length} selected
                      {teamUsers.length ? ` · ${teamUsers.length} active` : ''}
                    </span>
                    {transferMemberIds.length > 0 ? (
                      <button
                        type="button"
                        className="text-foreground underline-offset-2 hover:underline"
                        onClick={() => setTransferMemberIds([])}
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                  <div className="max-h-44 space-y-0.5 overflow-y-auto">
                    {transferFilteredMembers.map((user) => {
                      const checked = transferMemberIds.includes(user.id);
                      return (
                        <label
                          key={user.id}
                          className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1.5 text-sm hover:bg-muted/50"
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 size-4 shrink-0 accent-primary"
                            checked={checked}
                            onChange={() =>
                              setTransferMemberIds((current) =>
                                checked
                                  ? current.filter((id) => id !== user.id)
                                  : [...current, user.id],
                              )
                            }
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium leading-tight">
                              {user.name}
                            </span>
                            {user.email ? (
                              <span className="block truncate text-xs text-muted-foreground">
                                {user.email}
                              </span>
                            ) : null}
                          </span>
                        </label>
                      );
                    })}
                    {transferFilteredMembers.length === 0 ? (
                      <p className="px-1 py-2 text-xs text-muted-foreground">
                        {teamUsers.length === 0
                          ? 'No active users. Add members in Settings → Users.'
                          : 'No match for this search.'}
                      </p>
                    ) : null}
                  </div>
                </div>
              </FormField>
            )}

            {transferPreview ? (
              <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                {transferPreview}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {transferMode === 'auto_split'
                  ? 'Customers are shared evenly across active members of the selected teams.'
                  : 'Pick one member for all customers, or several — customers split evenly.'}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleTransferSubmit()}
              disabled={
                isLoading ||
                (transferMode === 'auto_split'
                  ? transferTeamIds.length === 0 || transferTeamMembers.length === 0
                  : transferMemberIds.length === 0)
              }
            >
              Assign to
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={state.type === 'sms'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send SMS</DialogTitle>
          </DialogHeader>
          <FormField label="Message">
            <FormTextarea
              rows={4}
              value={smsMessage}
              onChange={(e) => setSmsMessage(e.target.value)}
              placeholder="Assalamu Alaikum {name}, your modhu order…"
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSms}>
              Send SMS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function runCustomerBulkAction(
  actionId: CustomerBulkActionId,
  customerIds: string[],
  handlers: {
    openModal: (modal: CustomerBulkModalState) => void;
    bulkAction: (payload: {
      customerIds: string[];
      status?: CustomerStatus;
      note?: string;
      assignedAgentName?: string;
      assignedAgentNames?: string[];
      followUpDue?: string;
    }) => Promise<unknown>;
    exportRows: () => void;
  },
) {
  if (customerIds.length === 0) {
    toast.error('Select at least one customer');
    return;
  }

  const modal = bulkActionToModal(actionId, customerIds);
  if (modal) {
    handlers.openModal(modal);
    return;
  }

  if (actionId === 'export') {
    handlers.exportRows();
    return;
  }

  if (actionId === 'delete') {
    toast.success(`Deleted ${customerIds.length} customer(s) (mock)`);
  }
}
