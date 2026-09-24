'use client';

import * as React from 'react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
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
import { EmployeePicker } from '@/features/employees/components/employee-picker';
import { attendanceApi } from '@/features/settings/api/attendance-api';

export function ManualAttendancePunchDialog({
  open,
  onOpenChange,
  defaultEmployeeId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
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

  async function submit() {
    if (!employeeId) {
      toast.error('Select an employee');
      return;
    }
    if (note.trim().length < 3) {
      toast.error('Note must be at least 3 characters');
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
      toast.success(`Punch added · ${formatHmAmPm(time)}`);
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
          <FormField label="Employee">
            <EmployeePicker
              value={employeeId}
              onChange={setEmployeeId}
              placeholder="Select employee"
            />
          </FormField>
          <FormField label="Date">
            <FormInput
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </FormField>
          <FormField label="Time">
            <FormInput
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </FormField>
          <FormField label="Note">
            <FormTextarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Forgot to punch / device offline…"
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
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            {saving ? 'Saving…' : 'Save punch'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
