'use client';

import * as React from 'react';
import type { AttendanceEmployee } from '@laam/types';
import { toast } from 'sonner';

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
  formatHmAmPm,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';

export function ManualAttendancePunchDialog({
  open,
  onOpenChange,
  employees,
  defaultEmployeeId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: AttendanceEmployee[];
  defaultEmployeeId?: string;
  onSaved?: () => void | Promise<void>;
}) {
  const today = todayInTimeZone(ATTENDANCE_TIMEZONE);
  const [employeeId, setEmployeeId] = React.useState(defaultEmployeeId ?? '');
  const [date, setDate] = React.useState(today);
  const [time, setTime] = React.useState('10:00');
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setEmployeeId(defaultEmployeeId ?? '');
    setDate(today);
    setTime('10:00');
    setNote('');
  }, [open, defaultEmployeeId, today]);

  async function handleSave() {
    if (!employeeId) {
      toast.error('Select an employee');
      return;
    }
    if (note.trim().length < 3) {
      toast.error('Add a short reason (min 3 characters)');
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.createManualPunch({
        employeeId,
        date,
        time,
        note: note.trim(),
      });
      toast.success('Manual punch added');
      onOpenChange(false);
      await onSaved?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to add punch');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add manual punch</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <p className="text-xs text-muted-foreground">
            Bangladesh time ({ATTENDANCE_TIMEZONE}). Use this to correct a missing
            check-in/out. Reason is required for audit.
          </p>
          <FormField label="Employee" required>
            <FormSelect
              value={employeeId}
              onChange={setEmployeeId}
              placeholder="Select employee"
              searchPlaceholder="Search employee…"
              options={employees.map((e) => ({
                value: e.id,
                label: e.name,
                description: `PIN ${e.devicePin}`,
              }))}
              portal
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" required>
              <FormInput
                type="date"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
            </FormField>
            <FormField label="Time" required>
              <FormInput
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                Shows as {formatHmAmPm(time)}
              </p>
            </FormField>
          </div>
          <FormField label="Reason / note" required>
            <FormTextarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Device missed check-out — confirmed with manager"
              rows={3}
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Saving…' : 'Add punch'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
