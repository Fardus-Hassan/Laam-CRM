'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import type { LeaveType } from '@laam/types';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { env } from '@/config/env';
import { formatLeaveDatesDisplay } from '@/features/leave/components/leave-ui';

async function publicJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${env.apiUrl}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'message' in data
        ? String((data as { message: unknown }).message)
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export default function LeaveKioskPage() {
  const params = useParams();
  const slug = String(params.slug ?? '').trim().toLowerCase();
  const [types, setTypes] = React.useState<LeaveType[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [devicePin, setDevicePin] = React.useState('');
  const [employeeCode, setEmployeeCode] = React.useState('');
  const [leaveTypeId, setLeaveTypeId] = React.useState('');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [dayPart, setDayPart] = React.useState<'full' | 'am' | 'pm'>('full');
  const [reason, setReason] = React.useState('');
  const [doneMsg, setDoneMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!slug) return;
    setLoading(true);
    void publicJson<LeaveType[]>(`/public/tenants/${slug}/leave/types`)
      .then((list) => {
        setTypes(list);
        setLeaveTypeId((prev) => prev || list[0]?.id || '');
      })
      .catch((error) => {
        toast.error(error instanceof Error ? error.message : 'Failed to load leave types');
      })
      .finally(() => setLoading(false));
  }, [slug]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!slug) return;
    setSubmitting(true);
    setDoneMsg(null);
    try {
      const result = await publicJson<{
        status: string;
        employeeName: string;
        fromDate: string;
        toDate: string;
      }>(`/public/tenants/${slug}/leave/requests`, {
        method: 'POST',
        body: JSON.stringify({
          devicePin: devicePin.trim(),
          employeeCode: employeeCode.trim() || null,
          leaveTypeId,
          fromDate,
          toDate: dayPart === 'full' ? toDate || fromDate : fromDate,
          dayPart,
          reason: reason.trim(),
        }),
      });
      setDoneMsg(
        `Submitted for ${result.employeeName} (${formatLeaveDatesDisplay(
          result.fromDate,
          result.toDate,
        )}). Status: ${result.status.replace('_', ' ')}.`,
      );
      setReason('');
      toast.success('Leave request submitted');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  }

  if (!slug) {
    return (
      <main className="mx-auto max-w-md p-6">
        <p className="text-sm text-muted-foreground">Missing tenant slug in URL.</p>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-gradient-to-b from-zinc-100 to-zinc-50 px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Leave kiosk
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Request leave
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Use your attendance device PIN. No CRM login needed.
          </p>
        </div>

        <Card className="border-zinc-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Tenant: {slug}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <form className="space-y-3" onSubmit={(e) => void submit(e)}>
                <FormField label="Device PIN" required>
                  <FormInput
                    value={devicePin}
                    onChange={(e) => setDevicePin(e.target.value)}
                    placeholder="1001"
                    required
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </FormField>
                <FormField
                  label="Employee code"
                  hint="Required only if HR set a code on your profile"
                >
                  <FormInput
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="EMP-101"
                    autoComplete="off"
                  />
                </FormField>
                <FormField label="Leave type" required>
                  <FormSelect
                    value={leaveTypeId}
                    onChange={setLeaveTypeId}
                    options={types.map((t) => ({
                      value: t.id,
                      label: t.name,
                    }))}
                    placeholder="Select type"
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-2">
                  <FormField label="From" required>
                    <FormInput
                      type="date"
                      value={fromDate}
                      onChange={(e) => {
                        setFromDate(e.target.value);
                        if (!toDate) setToDate(e.target.value);
                      }}
                      required
                    />
                  </FormField>
                  <FormField label="To" required>
                    <FormInput
                      type="date"
                      value={toDate}
                      disabled={dayPart !== 'full'}
                      onChange={(e) => setToDate(e.target.value)}
                      required={dayPart === 'full'}
                    />
                  </FormField>
                </div>
                <FormField label="Day part">
                  <FormSelect
                    value={dayPart}
                    onChange={(v) => {
                      const next = v as 'full' | 'am' | 'pm';
                      setDayPart(next);
                      if (next !== 'full' && fromDate) setToDate(fromDate);
                    }}
                    options={[
                      { value: 'full', label: 'Full day' },
                      { value: 'am', label: 'Morning (AM)' },
                      { value: 'pm', label: 'Afternoon (PM)' },
                    ]}
                  />
                </FormField>
                <FormField label="Reason" required>
                  <FormInput
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Why do you need leave?"
                    required
                    minLength={3}
                    maxLength={250}
                  />
                </FormField>
                <Button type="submit" className="w-full" disabled={submitting || !leaveTypeId}>
                  {submitting ? 'Submitting…' : 'Submit leave request'}
                </Button>
                {doneMsg ? (
                  <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                    {doneMsg}
                  </p>
                ) : null}
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
