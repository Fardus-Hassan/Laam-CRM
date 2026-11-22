'use client';

import * as React from 'react';
import type { HrOrgOption } from '@laam/types';
import { toast } from 'sonner';

import { DatePicker } from '@/components/date-range/date-picker';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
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
import {
  ATTENDANCE_TIMEZONE,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import { EmployeePicker } from '@/features/employees/components/employee-picker';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { attendanceApi } from '@/features/settings/api/attendance-api';

type ScopeMode = 'all' | 'department' | 'team' | 'employee';

export function HrBulkAttendanceDialog({
  open,
  onOpenChange,
  mode,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'late-consider' | 'mark-present';
  onDone?: () => void | Promise<void>;
}) {
  const { user } = useAuth();
  const organizationId = user?.organizationId ?? '';
  const today = todayInTimeZone(ATTENDANCE_TIMEZONE);
  const [date, setDate] = React.useState(today);
  const [scope, setScope] = React.useState<ScopeMode>('all');
  const [department, setDepartment] = React.useState('');
  const [teamId, setTeamId] = React.useState('');
  const [employeeId, setEmployeeId] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [checkInTime, setCheckInTime] = React.useState('10:00');
  const [checkOutTime, setCheckOutTime] = React.useState('19:00');
  const [saving, setSaving] = React.useState(false);
  const [departments, setDepartments] = React.useState<HrOrgOption[]>([]);
  const [teams, setTeams] = React.useState<Array<{ id: string; name: string }>>(
    [],
  );

  React.useEffect(() => {
    if (!open) return;
    setDate(today);
    setScope('all');
    setDepartment('');
    setTeamId('');
    setEmployeeId('');
    setReason(
      mode === 'late-consider'
        ? ''
        : 'Attendance device offline — marked present by HR',
    );
    setCheckInTime('10:00');
    setCheckOutTime('19:00');
  }, [open, mode, today]);

  React.useEffect(() => {
    if (!open || !organizationId) return;
    void attendanceApi
      .listHrOptions('department')
      .then((rows) => setDepartments(rows.filter((r) => r.isActive !== false)))
      .catch(() => setDepartments([]));
    void rbacApi
      .listTeams(organizationId)
      .then((rows) =>
        setTeams(
          rows.map((t) => ({
            id: t.id,
            name: t.name,
          })),
        ),
      )
      .catch(() => setTeams([]));
  }, [open, organizationId]);

  async function submit() {
    if (reason.trim().length < 3) {
      toast.error('Add a short reason (min 3 characters)');
      return;
    }
    if (scope === 'department' && !department) {
      toast.error('Select a department');
      return;
    }
    if (scope === 'team' && !teamId) {
      toast.error('Select a team');
      return;
    }
    if (scope === 'employee' && !employeeId) {
      toast.error('Select an employee');
      return;
    }

    const scopePayload = {
      date,
      ...(scope === 'department' ? { department } : {}),
      ...(scope === 'team' ? { teamId } : {}),
      ...(scope === 'employee' ? { employeeIds: [employeeId] } : {}),
    };

    setSaving(true);
    try {
      const result =
        mode === 'late-consider'
          ? await attendanceApi.bulkLateConsider({
              ...scopePayload,
              remark: reason.trim(),
            })
          : await attendanceApi.bulkMarkPresent({
              ...scopePayload,
              note: reason.trim(),
              checkInTime,
              checkOutTime,
            });
      toast.success(
        `${result.applied} applied · ${result.skipped} skipped · ${result.matched} matched`,
      );
      onOpenChange(false);
      await onDone?.();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Bulk action failed',
      );
    } finally {
      setSaving(false);
    }
  }

  const title =
    mode === 'late-consider'
      ? 'Bulk late consider'
      : 'Mark present (device off)';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <FormField label="Date" required>
            <DatePicker
              value={new Date(`${date}T12:00:00`)}
              onChange={(d) => {
                if (!d) return;
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                setDate(`${y}-${m}-${day}`);
              }}
              align="start"
              className="w-full"
            />
          </FormField>

          <FormField label="Who" required>
            <FormSelect
              value={scope}
              onChange={(v) => setScope(v as ScopeMode)}
              searchable={false}
              options={[
                { value: 'all', label: 'Everyone' },
                { value: 'department', label: 'Department' },
                { value: 'team', label: 'Team' },
                { value: 'employee', label: 'Specific employee' },
              ]}
              portal
            />
          </FormField>

          {scope === 'department' ? (
            <FormField label="Department" required>
              <FormSelect
                value={department}
                onChange={setDepartment}
                placeholder="Select department"
                searchPlaceholder="Search…"
                options={departments.map((d) => ({
                  value: d.label,
                  label: d.label,
                }))}
                portal
              />
            </FormField>
          ) : null}

          {scope === 'team' ? (
            <FormField label="Team" required>
              <FormSelect
                value={teamId}
                onChange={setTeamId}
                placeholder="Select team"
                searchPlaceholder="Search…"
                options={teams.map((t) => ({
                  value: t.id,
                  label: t.name,
                }))}
                portal
              />
            </FormField>
          ) : null}

          {scope === 'employee' ? (
            <FormField label="Employee" required>
              <EmployeePicker
                value={employeeId}
                onChange={setEmployeeId}
                portal
              />
            </FormField>
          ) : null}

          {mode === 'mark-present' ? (
            <div className="grid grid-cols-2 gap-2">
              <FormField label="Check-in">
                <FormInput
                  type="time"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                />
              </FormField>
              <FormField label="Check-out">
                <FormInput
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                />
              </FormField>
            </div>
          ) : null}

          <FormField
            label={mode === 'late-consider' ? 'Reason' : 'Note'}
            required
          >
            <FormTextarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder={
                mode === 'late-consider'
                  ? 'e.g. Traffic jam / office event / manager approved…'
                  : 'e.g. Device power failure — whole floor'
              }
            />
          </FormField>

          <p className="text-xs text-muted-foreground">
            {mode === 'late-consider'
              ? 'Only late employees in scope are considered. Salary late cut is waived; check-in time stays the same.'
              : 'Creates MANUAL check-in/out for people who are not already present (skips leave / off days).'}
          </p>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => void submit()}
          >
            {saving ? 'Working…' : mode === 'late-consider' ? 'Consider' : 'Mark present'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
