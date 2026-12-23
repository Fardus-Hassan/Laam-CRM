'use client';

import * as React from 'react';
import type { BulkActionId, OrgTeam, OrderListRow, TenantUser } from '@laam/types';
import { toast } from 'sonner';

import { assertBulkItem, useBulkProgress } from '@/components/bulk-progress/bulk-progress-provider';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormSelect } from '@/components/form/form-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FulfillmentWarehouseSelect } from '@/features/orders/components/shared/fulfillment-warehouse-select';
import { exportOrdersTable } from '@/features/orders/lib/export-orders-csv';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import type { TableExportFormat } from '@/lib/export-csv';
import { useOrderMutations } from '@/features/orders/hooks/use-order-mutations';
import { OrderStatusDialog } from '@/features/orders/components/shared/order-status-dialog';
import { orderSmsApi, smsSettingsApi } from '@/features/settings/api/sms-settings-api';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { ordersApi } from '@/features/orders/api/orders-api';

type BulkModalState =
  | { type: 'sms'; orderIds: string[] }
  | { type: 'status'; orderIds: string[]; preferredStatus?: string }
  | { type: 'courier'; orderIds: string[]; courier: string }
  | { type: 'transfer'; orderIds: string[] }
  | { type: 'export'; orderIds: string[] }
  | { type: 'followup'; orderIds: string[] }
  | null;

type OrderBulkModalsProps = {
  state: BulkModalState;
  selectedRows?: OrderListRow[];
  onClose: () => void;
  onSuccess?: () => void;
};

export function OrderBulkModals({ state, selectedRows = [], onClose, onSuccess }: OrderBulkModalsProps) {
  const { bulkAction, bulkSetFollowUp, isLoading } = useOrderMutations();
  const { run } = useBulkProgress();
  const reportBrand = useReportBrand('Order export');
  const { can } = usePermissions();
  /** Warehouse bookers often lack Users access — they use org Logistic defaults. */
  const canPickCourierTeams = can('users.view');
  const [smsTemplates, setSmsTemplates] = React.useState<
    Array<{ id: string; label: string; message: string }>
  >([]);
  const [smsTemplate, setSmsTemplate] = React.useState('');
  const [smsMessage, setSmsMessage] = React.useState('');
  const [smsSending, setSmsSending] = React.useState(false);
  const [transferMode, setTransferMode] = React.useState<'auto_split' | 'members'>('members');
  const [transferTeamIds, setTransferTeamIds] = React.useState<string[]>([]);
  const [transferMemberIds, setTransferMemberIds] = React.useState<string[]>([]);
  const [transferMemberQuery, setTransferMemberQuery] = React.useState('');
  const [teamUsers, setTeamUsers] = React.useState<TenantUser[]>([]);
  const [teams, setTeams] = React.useState<OrgTeam[]>([]);
  const [followUpDate, setFollowUpDate] = React.useState('');
  const [holdReason, setHoldReason] = React.useState('');
  const [holdReasons, setHoldReasons] = React.useState<Array<{ value: string; label: string }>>([]);
  const [courierWarehouseId, setCourierWarehouseId] = React.useState('');
  const [courierMode, setCourierMode] = React.useState<'auto_split' | 'specific_member'>('auto_split');
  const [courierTeamIds, setCourierTeamIds] = React.useState<string[]>([]);
  const [courierMemberId, setCourierMemberId] = React.useState('');
  const [courierDefaultsOk, setCourierDefaultsOk] = React.useState(false);
  const [courierDefaultsLabel, setCourierDefaultsLabel] = React.useState('');
  const [courierDefaultsLoading, setCourierDefaultsLoading] = React.useState(false);

  React.useEffect(() => {
    if (state?.type === 'courier') {
      setCourierWarehouseId('');
      setCourierMemberId('');
      setCourierDefaultsOk(false);
      setCourierDefaultsLabel('');
    }
    if (state?.type === 'transfer') {
      setTransferMode('members');
      setTransferTeamIds([]);
      setTransferMemberIds([]);
      setTransferMemberQuery('');
    }
    if (state?.type === 'followup') {
      setHoldReason('');
      void ordersApi
        .getFormOptions()
        .then((options) => setHoldReasons(options.holdReasons ?? []))
        .catch(() => setHoldReasons([]));
    }
  }, [state]);

  React.useEffect(() => {
    if (state?.type !== 'transfer') return;
    let cancelled = false;
    void Promise.all([rbacApi.listTeams(''), rbacApi.listUsers(''), ordersApi.getRoutingConfig()])
      .then(([orgTeams, users, cfg]) => {
        if (cancelled) return;
        setTeams(orgTeams);
        setTeamUsers(users.filter((u) => u.status === 'active'));
        if (cfg.orderRouting.teamIds.length > 0) {
          setTransferTeamIds(cfg.orderRouting.teamIds);
        }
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

  React.useEffect(() => {
    if (state?.type !== 'courier') return;
    let cancelled = false;
    setCourierDefaultsLoading(true);

    void (async () => {
      try {
        const cfg = await ordersApi.getRoutingConfig();
        if (cancelled) return;
        const rule = cfg.courierRouting;
        setCourierMode(rule.mode);
        setCourierTeamIds(rule.teamIds ?? []);
        setCourierMemberId(rule.assigneeUserId ?? '');
        const ok =
          rule.mode === 'specific_member'
            ? Boolean(rule.assigneeUserId?.trim())
            : (rule.teamIds?.length ?? 0) > 0;
        setCourierDefaultsOk(ok);
        setCourierDefaultsLabel(
          rule.mode === 'specific_member'
            ? 'Specific member (org default)'
            : `Auto-split · ${(rule.teamIds?.length ?? 0)} team(s) (org default)`,
        );
      } catch {
        if (cancelled) return;
        setCourierDefaultsOk(false);
        setCourierDefaultsLabel('');
      } finally {
        if (!cancelled) setCourierDefaultsLoading(false);
      }

      if (!canPickCourierTeams) return;
      try {
        const [orgTeams, users] = await Promise.all([
          rbacApi.listTeams(''),
          rbacApi.listUsers(''),
        ]);
        if (cancelled) return;
        setTeams(orgTeams);
        setTeamUsers(users.filter((u) => u.status === 'active'));
      } catch {
        if (cancelled) return;
        setTeams([]);
        setTeamUsers([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [state?.type, canPickCourierTeams]);

  const courierMemberOptions = React.useMemo(() => {
    if (courierTeamIds.length === 0) return [];
    return teamUsers
      .filter((u) => u.teamId && courierTeamIds.includes(u.teamId))
      .map((u) => ({
        value: u.id,
        label: u.email ? `${u.name} · ${u.email}` : u.name,
      }));
  }, [courierTeamIds, teamUsers]);

  const transferTeamMemberCount = React.useMemo(() => {
    if (transferTeamIds.length === 0) return 0;
    return teamUsers.filter((u) => u.teamId && transferTeamIds.includes(u.teamId)).length;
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
    const orderCount = state?.type === 'transfer' ? state.orderIds.length : 0;
    const memberCount =
      transferMode === 'auto_split' ? transferTeamMemberCount : transferMemberIds.length;
    if (orderCount === 0 || memberCount === 0) return null;
    const base = Math.floor(orderCount / memberCount);
    const rem = orderCount % memberCount;
    if (memberCount === 1) {
      return `${orderCount} order${orderCount === 1 ? '' : 's'} → 1 member`;
    }
    if (rem === 0) {
      return `${orderCount} orders → ~${base} each across ${memberCount} members`;
    }
    return `${orderCount} orders → ${base}–${base + 1} each across ${memberCount} members (fair load)`;
  }, [
    state,
    transferMode,
    transferTeamMemberCount,
    transferMemberIds.length,
  ]);

  React.useEffect(() => {
    if (state?.type !== 'sms') return;
    let cancelled = false;
    void smsSettingsApi
      .listTemplates()
      .then((list) => {
        if (cancelled) return;
        const enabled = list.filter((t) => t.enabled);
        setSmsTemplates(enabled.map((t) => ({ id: t.id, label: t.label, message: t.message })));
        const first = enabled[0];
        if (first) {
          setSmsTemplate(first.id);
          setSmsMessage(first.message);
        }
      })
      .catch(() => {
        if (!cancelled) setSmsTemplates([]);
      });
    return () => {
      cancelled = true;
    };
  }, [state?.type]);

  React.useEffect(() => {
    if (state?.type === 'sms') {
      const template = smsTemplates.find((t) => t.id === smsTemplate);
      if (template) setSmsMessage(template.message ?? '');
    }
  }, [smsTemplate, smsTemplates, state?.type]);

  React.useEffect(() => {
    if (state?.type === 'followup' && !followUpDate) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      setFollowUpDate(tomorrow.toISOString().slice(0, 10));
    }
  }, [state?.type, followUpDate]);

  if (!state) {
    return null;
  }

  async function handleSmsSubmit() {
    if (state?.type !== 'sms') return;
    if (!smsMessage.trim()) {
      toast.error('Enter SMS message');
      return;
    }
    setSmsSending(true);
    try {
      const message = smsMessage.trim();
      const ids = state.orderIds;
      if (ids.length > 1) {
        onClose();
        await run({
          title: 'Sending SMS',
          items: ids,
          work: (id) => assertBulkItem(orderSmsApi.bulk({ orderIds: [id], message })),
        });
      } else {
        const result = await orderSmsApi.bulk({ orderIds: ids, message });
        if (result.failedCount > 0) {
          toast.warning(
            `SMS: ${result.successCount} sent, ${result.failedCount} failed. Check Settings → SMS if all failed.`,
          );
        } else {
          toast.success(result.message || `SMS sent to ${result.successCount} order(s)`);
        }
      }
      onSuccess?.();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Bulk SMS failed');
    } finally {
      setSmsSending(false);
    }
  }

  async function handleStatusSubmit(
    nextStatus: string,
    meta?: {
      fulfillmentWarehouseId?: string;
      followUpDate?: string;
      statusReason?: string;
    },
  ) {
    if (state?.type !== 'status') return;
    if (!nextStatus.trim()) {
      toast.error('Select a status');
      return;
    }
    if (state.orderIds.length > 1) onClose();
    await bulkAction({
      action: 'status_change',
      orderIds: state.orderIds,
      status: nextStatus.trim(),
      ...(meta?.fulfillmentWarehouseId
        ? { fulfillmentWarehouseId: meta.fulfillmentWarehouseId }
        : {}),
      ...(meta?.followUpDate ? { followUpDate: meta.followUpDate } : {}),
      ...(meta?.statusReason ? { statusReason: meta.statusReason } : {}),
    });
    onSuccess?.();
    onClose();
  }

  async function handleCourierSubmit() {
    if (state?.type !== 'courier') return;
    const courier = state.courier.toLowerCase();
    if (courier !== 'pathao' && courier !== 'carrybee') {
      toast.error('Bulk submit supports Pathao and Carrybee only');
      return;
    }
    if (!courierWarehouseId.trim()) {
      toast.error('Select a fulfillment warehouse before booking courier');
      return;
    }

    const useOrgDefaults = !canPickCourierTeams;
    if (useOrgDefaults) {
      if (!courierDefaultsOk) {
        toast.error(
          'Set Logistic (courier KPI) teams in Settings → Assignment routing, then try again',
        );
        return;
      }
    } else if (courierTeamIds.length === 0) {
      toast.error('Select at least one team, or save Logistic defaults in Assignment routing');
      return;
    } else if (courierMode === 'specific_member' && !courierMemberId) {
      toast.error('Select a specific member');
      return;
    }

    try {
      if (state.orderIds.length > 1) onClose();
      await bulkAction({
        action: 'courier_submit',
        orderIds: state.orderIds,
        courier,
        fulfillmentWarehouseId: courierWarehouseId.trim(),
        // Omit routing overrides so server uses OrgRoutingConfig.courierRouting.
        ...(useOrgDefaults
          ? {}
          : {
              assignmentMode: courierMode,
              routingTeamIds: courierTeamIds,
              routingUserId:
                courierMode === 'specific_member' ? courierMemberId : undefined,
            }),
      });
      onSuccess?.();
      onClose();
    } catch {
      // toast already shown by mutation hook
    }
  }

  async function handleTransferSubmit() {
    if (state?.type !== 'transfer') return;

    if (transferMode === 'auto_split') {
      if (transferTeamIds.length === 0) {
        toast.error('Select at least one team');
        return;
      }
      if (transferTeamMemberCount === 0) {
        toast.error('Selected team(s) have no active members');
        return;
      }
      if (state.orderIds.length > 1) onClose();
      await bulkAction({
        action: 'transfer_employee',
        orderIds: state.orderIds,
        assignmentMode: 'auto_split',
        routingTeamIds: transferTeamIds,
      });
      onSuccess?.();
      onClose();
      return;
    }

    if (transferMemberIds.length === 0) {
      toast.error('Select at least one member');
      return;
    }
    const selected = teamUsers.filter((u) => transferMemberIds.includes(u.id));
    if (selected.length === 0) {
      toast.error('Select at least one member');
      return;
    }
    if (state.orderIds.length > 1) onClose();
    await bulkAction({
      action: 'transfer_employee',
      orderIds: state.orderIds,
      assignmentMode: 'specific_member',
      employeeUserIds: selected.map((u) => u.id),
      employeeUserId: selected.length === 1 ? selected[0]!.id : undefined,
      employeeName: selected.length === 1 ? selected[0]!.name : undefined,
    });
    onSuccess?.();
    onClose();
  }

  async function handleFollowUpSubmit() {
    if (state?.type !== 'followup') return;
    if (!followUpDate) {
      toast.error('Select a follow-up date');
      return;
    }
    if (!holdReason.trim()) {
      toast.error('Select a hold reason');
      return;
    }
    if (state.orderIds.length > 1) onClose();
    await bulkSetFollowUp(state.orderIds, followUpDate, holdReason.trim());
    onSuccess?.();
    if (state.orderIds.length <= 1) onClose();
  }

  function handleExport(format: TableExportFormat) {
    if (state?.type !== 'export') return;
    if (selectedRows.length === 0) {
      toast.error('No row data available for export');
      return;
    }
    exportOrdersTable(selectedRows, format, reportBrand);
    toast.success(
      format === 'pdf'
        ? 'Print dialog opened — choose Save as PDF'
        : `Exported ${selectedRows.length} order(s)`,
    );
    onClose();
  }

  return (
    <>
      <Dialog open={state.type === 'sms'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send SMS to {state.type === 'sms' ? state.orderIds.length : 0} orders</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <FormField label="Template">
              <FormSearchSelect
                value={smsTemplate}
                onChange={setSmsTemplate}
                options={smsTemplates.map((t) => ({ value: t.id, label: t.label }))}
                searchable={false}
              />
            </FormField>
            <FormField label="Message">
              <FormTextarea
                rows={4}
                value={smsMessage}
                onChange={(e) => setSmsMessage(e.target.value)}
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleSmsSubmit()} disabled={isLoading || smsSending}>
              {smsSending ? 'Sending…' : 'Send SMS'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OrderStatusDialog
        open={state.type === 'status'}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        currentStatus=""
        allowSameStatus
        preferredStatus={
          state.type === 'status' ? state.preferredStatus : undefined
        }
        title={
          state.type === 'status'
            ? `Change status for ${state.orderIds.length} order${state.orderIds.length === 1 ? '' : 's'}`
            : 'Change status'
        }
        onSelect={handleStatusSubmit}
      />

      <Dialog open={state.type === 'courier'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit to {state.type === 'courier' ? state.courier : 'courier'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {state.type === 'courier'
                ? `${state.orderIds.length} order(s) will be submitted to ${state.courier} API.`
                : null}
            </p>
            <FulfillmentWarehouseSelect
              value={courierWarehouseId}
              onChange={setCourierWarehouseId}
              disabled={isLoading}
            />
            {canPickCourierTeams ? (
              <>
                <FormField label="Routing mode">
                  <FormSearchSelect
                    value={courierMode}
                    onChange={(v) =>
                      setCourierMode(v === 'specific_member' ? 'specific_member' : 'auto_split')
                    }
                    searchable={false}
                    options={[
                      { value: 'auto_split', label: 'Auto split selected team members' },
                      { value: 'specific_member', label: 'Assign specific member' },
                    ]}
                  />
                </FormField>
                <FormField label="Team pool (one or more)">
                  <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border p-2">
                    {teams.map((team) => {
                      const checked = courierTeamIds.includes(team.id);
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
                              setCourierTeamIds((current) =>
                                checked
                                  ? current.filter((id) => id !== team.id)
                                  : [...current, team.id],
                              )
                            }
                          />
                          <span>{team.name}</span>
                        </label>
                      );
                    })}
                    {teams.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No teams found. Create them on Users, or set Logistic defaults in
                        Assignment routing.
                      </p>
                    ) : null}
                  </div>
                </FormField>
                {courierMode === 'specific_member' ? (
                  <FormField label="Specific member">
                    <FormSearchSelect
                      value={courierMemberId}
                      onChange={setCourierMemberId}
                      options={courierMemberOptions}
                      placeholder="Select member"
                    />
                  </FormField>
                ) : null}
              </>
            ) : (
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
                <p className="font-medium text-foreground">Logistic assignment</p>
                {courierDefaultsLoading ? (
                  <p className="mt-1 text-xs text-muted-foreground">Loading org defaults…</p>
                ) : courierDefaultsOk ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Using {courierDefaultsLabel}. Change this in Settings → Assignment
                    routing (Logistic courier KPI) — no Users access needed for Warehouse.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-destructive">
                    Org logistic defaults are not set. Ask an admin to configure Settings →
                    Assignment routing → Logistic (courier KPI).
                  </p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleCourierSubmit()}
              disabled={
                isLoading ||
                !courierWarehouseId.trim() ||
                (canPickCourierTeams
                  ? courierTeamIds.length === 0 ||
                    (courierMode === 'specific_member' && !courierMemberId)
                  : courierDefaultsLoading || !courierDefaultsOk)
              }
            >
              Confirm submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={state.type === 'transfer'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Assign to {state.type === 'transfer' ? state.orderIds.length : 0} order
              {state.type === 'transfer' && state.orderIds.length === 1 ? '' : 's'}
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
                  ? 'Orders are shared fairly across active members of the selected teams (least open workload first).'
                  : 'Pick one member for all orders, or several — orders split evenly with fair load balancing.'}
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
                  ? transferTeamIds.length === 0 || transferTeamMemberCount === 0
                  : transferMemberIds.length === 0)
              }
            >
              Assign to
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={state.type === 'followup'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set follow-up</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Move {state.type === 'followup' ? state.orderIds.length : 0} order(s) to On Hold
            and schedule the callback date. On that date they enter Hold Followup; if still
            unresolved at day end they return to On Hold.
          </p>
          <FormField label="Follow-up date">
            <FormInput
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
            />
          </FormField>
          <FormField label="Hold reason" required>
            <FormSelect
              value={holdReason}
              onChange={setHoldReason}
              options={holdReasons}
              placeholder={holdReasons.length ? 'Select reason' : 'Add a reason in Order form options'}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleFollowUpSubmit()}
              disabled={isLoading || !followUpDate || !holdReason.trim()}
            >
              Set follow-up
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={state.type === 'export'} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Export orders</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Download CSV, Excel, or branded PDF with order number, customer, amount, payment, and
            address for {state.type === 'export' ? state.orderIds.length : 0} selected order(s).
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" variant="outline" onClick={() => handleExport('csv')}>
              CSV
            </Button>
            <Button type="button" variant="outline" onClick={() => handleExport('excel')}>
              Excel
            </Button>
            <Button type="button" onClick={() => handleExport('pdf')}>
              PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function bulkActionToModal(
  actionId: BulkActionId,
  orderIds: string[],
): BulkModalState {
  if (actionId === 'send_sms') return { type: 'sms', orderIds };
  if (actionId === 'status_change') return { type: 'status', orderIds };
  if (actionId === 'transfer') return { type: 'transfer', orderIds };
  if (actionId === 'export') return { type: 'export', orderIds };
  if (actionId === 'set_followup') return { type: 'followup', orderIds };
  if (actionId === 'submit_pathao') return { type: 'courier', orderIds, courier: 'Pathao' };
  if (actionId === 'submit_carrybee') return { type: 'courier', orderIds, courier: 'Carrybee' };
  return null;
}
