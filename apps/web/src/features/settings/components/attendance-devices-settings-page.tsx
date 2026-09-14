'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceConnectionInfo,
  AttendanceDevice,
  AttendanceEmployee,
  AttendancePunch,
} from '@laam/types';
import { ArrowLeft, Plus, RefreshCw, Trash2, Zap } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { formatAttendanceDateTime } from '@/features/attendance/components/attendance-shared';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function formatWhen(iso: string | null | undefined) {
  return formatAttendanceDateTime(iso);
}

export function AttendanceDevicesSettingsPage() {
  const [connection, setConnection] = React.useState<AttendanceConnectionInfo | null>(null);
  const [devices, setDevices] = React.useState<AttendanceDevice[]>([]);
  const [employees, setEmployees] = React.useState<AttendanceEmployee[]>([]);
  const [punches, setPunches] = React.useState<AttendancePunch[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [savingDevice, setSavingDevice] = React.useState(false);
  const [savingEmployee, setSavingEmployee] = React.useState(false);

  const [name, setName] = React.useState('');
  const [shortName, setShortName] = React.useState('');
  const [serialNumber, setSerialNumber] = React.useState('');
  const [deviceModel, setDeviceModel] = React.useState('');
  const [locationName, setLocationName] = React.useState('');

  const [empPin, setEmpPin] = React.useState('');
  const [empName, setEmpName] = React.useState('');
  const [empCode, setEmpCode] = React.useState('');
  const [empUserId, setEmpUserId] = React.useState('');
  const [empManagerUserId, setEmpManagerUserId] = React.useState('');
  const [empWorkStart, setEmpWorkStart] = React.useState('');
  const [empWorkEnd, setEmpWorkEnd] = React.useState('');
  const [crmUsers, setCrmUsers] = React.useState<
    Array<{ id: string; name: string; email: string; status: string }>
  >([]);

  const [simDeviceId, setSimDeviceId] = React.useState('');
  const [simPin, setSimPin] = React.useState('');
  const [simulating, setSimulating] = React.useState(false);
  const [deletingPunchId, setDeletingPunchId] = React.useState<string | null>(null);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [c, d, e, p, users] = await Promise.all([
        attendanceApi.connection(),
        attendanceApi.listDevices(),
        attendanceApi.listEmployees(),
        attendanceApi.listPunches({ limit: 40 }),
        rbacApi.listUsers('').catch(() => []),
      ]);
      setConnection(c);
      setDevices(d);
      setEmployees(e);
      setPunches(p);
      setCrmUsers(
        users
          .filter((u) => u.status === 'active' || u.status === 'invited')
          .map((u) => ({ id: u.id, name: u.name, email: u.email, status: u.status })),
      );
      setSimDeviceId((prev) => prev || d[0]?.id || '');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleAddDevice(event: React.FormEvent) {
    event.preventDefault();
    setSavingDevice(true);
    try {
      await attendanceApi.createDevice({
        name: name.trim(),
        shortName: shortName.trim() || null,
        serialNumber: serialNumber.trim(),
        deviceModel: deviceModel.trim() || null,
        locationName: locationName.trim() || null,
        brandName: 'ZKTeco',
        enabled: true,
      });
      toast.success('Device added');
      setName('');
      setShortName('');
      setSerialNumber('');
      setDeviceModel('');
      setLocationName('');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to add device');
    } finally {
      setSavingDevice(false);
    }
  }

  async function handleAddEmployee(event: React.FormEvent) {
    event.preventDefault();
    if ((empWorkStart && !empWorkEnd) || (!empWorkStart && empWorkEnd)) {
      toast.error('Set both shift start and end, or leave both blank');
      return;
    }
    setSavingEmployee(true);
    try {
      const linked = crmUsers.find((u) => u.id === empUserId);
      await attendanceApi.createEmployee({
        devicePin: empPin.trim(),
        name: empName.trim() || linked?.name || null,
        employeeCode: empCode.trim() || null,
        userId: empUserId || null,
        managerUserId: empManagerUserId || null,
        workStartTime: empWorkStart.trim() || null,
        workEndTime: empWorkEnd.trim() || null,
      });
      toast.success('Employee mapped');
      setEmpPin('');
      setEmpName('');
      setEmpCode('');
      setEmpUserId('');
      setEmpManagerUserId('');
      setEmpWorkStart('');
      setEmpWorkEnd('');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to add employee');
    } finally {
      setSavingEmployee(false);
    }
  }

  async function handleDeleteDevice(id: string) {
    if (!window.confirm('Remove this device from CRM?')) return;
    try {
      await attendanceApi.deleteDevice(id);
      toast.success('Device removed');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Delete failed');
    }
  }

  async function handleDeactivateEmployee(id: string) {
    if (
      !window.confirm(
        'Deactivate this employee? History is kept; they stop appearing on active attendance/leave lists. You can reactivate later.',
      )
    ) {
      return;
    }
    try {
      await attendanceApi.deleteEmployee(id);
      toast.success('Employee deactivated');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Deactivate failed');
    }
  }

  async function handleReactivateEmployee(id: string) {
    try {
      await attendanceApi.updateEmployee(id, { isActive: true });
      toast.success('Employee reactivated');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Reactivate failed');
    }
  }

  async function handleSimulate() {
    if (!simDeviceId || !simPin.trim()) {
      toast.error('Select a device and enter PIN');
      return;
    }
    setSimulating(true);
    try {
      await attendanceApi.simulatePunch(simDeviceId, { devicePin: simPin.trim() });
      toast.success('Test punch saved');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Simulate failed');
    } finally {
      setSimulating(false);
    }
  }

  async function handleDeletePunch(punch: AttendancePunch) {
    if (punch.serialNumber !== 'MANUAL') {
      toast.error('Only manual correction punches can be deleted');
      return;
    }
    if (
      !window.confirm(
        `Delete manual punch for ${punch.employeeName ?? punch.devicePin} at ${formatWhen(punch.punchedAt)}?`,
      )
    ) {
      return;
    }
    setDeletingPunchId(punch.id);
    try {
      await attendanceApi.deletePunch(punch.id);
      toast.success('Manual punch undone');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Delete failed');
    } finally {
      setDeletingPunchId(null);
    }
  }

  return (
    <PageShell
      title="Attendance devices"
      description="Register ZKTeco devices, map employee PINs, and receive ADMS punches into Laam CRM."
      breadcrumbs={[
        { label: 'Settings', href: '/dashboard/settings' },
        { label: 'Integrations', href: '/dashboard/settings/integrations' },
        { label: 'Attendance devices' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/dashboard/settings/integrations">
              <ArrowLeft className="size-3.5" />
              Integrations
            </Link>
          </Button>
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/dashboard/settings/attendance">Attendance setup</Link>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </div>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Device setup (ADMS)</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                <p className="text-xs text-muted-foreground">
                  Server base:{' '}
                  <span className="font-medium text-foreground">
                    {connection?.admsBaseUrl ?? '—'}
                  </span>{' '}
                  · Path: <code className="text-[11px]">{connection?.admsPathHint}</code>
                </p>
                <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                  {(connection?.instructions ?? []).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  Devices: {connection?.enabledDeviceCount ?? 0} enabled /{' '}
                  {connection?.deviceCount ?? 0} total
                </p>
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">Add device</CardTitle>
                </CardHeader>
                <CardContent className={ORDER_SECTION_BODY_CLASS}>
                  <Can permission="settings.manage">
                    <form className="space-y-3" onSubmit={(e) => void handleAddDevice(e)}>
                      <FormField label="Name" required>
                        <FormInput
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="HQ SF2A"
                          required
                        />
                      </FormField>
                      <FormField label="Short name">
                        <FormInput
                          value={shortName}
                          onChange={(e) => setShortName(e.target.value)}
                          placeholder="SF2A"
                        />
                      </FormField>
                      <FormField label="Serial number" required>
                        <FormInput
                          value={serialNumber}
                          onChange={(e) => setSerialNumber(e.target.value)}
                          placeholder="NYU7260505008"
                          required
                        />
                      </FormField>
                      <FormField label="Model">
                        <FormInput
                          value={deviceModel}
                          onChange={(e) => setDeviceModel(e.target.value)}
                          placeholder="SenseFace 2A"
                        />
                      </FormField>
                      <FormField label="Location / office">
                        <FormInput
                          value={locationName}
                          onChange={(e) => setLocationName(e.target.value)}
                          placeholder="HQ / Factory / Corporate Sales"
                        />
                      </FormField>
                      <Button type="submit" size="sm" disabled={savingDevice}>
                        <Plus className="size-3.5" />
                        {savingDevice ? 'Saving…' : 'Add device'}
                      </Button>
                    </form>
                  </Can>
                </CardContent>
              </Card>

              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">Map employee PIN</CardTitle>
                </CardHeader>
                <CardContent className={ORDER_SECTION_BODY_CLASS}>
                  <Can permission="settings.manage">
                    <form className="space-y-3" onSubmit={(e) => void handleAddEmployee(e)}>
                      <FormField label="Device PIN" required>
                        <FormInput
                          value={empPin}
                          onChange={(e) => setEmpPin(e.target.value)}
                          placeholder="1001"
                          required
                        />
                      </FormField>
                      <FormField
                        label="Link CRM user (optional)"
                        hint="Who has a login in Users — leave empty for staff without CRM access"
                      >
                        <FormSelect
                          value={empUserId}
                          onChange={(id) => {
                            setEmpUserId(id);
                            const linked = crmUsers.find((u) => u.id === id);
                            if (linked && !empName.trim()) setEmpName(linked.name);
                          }}
                          placeholder="No CRM user — attendance only"
                          searchPlaceholder="Search users…"
                          options={[
                            { value: '', label: 'No CRM user — attendance only' },
                            ...crmUsers.map((u) => ({
                              value: u.id,
                              label: u.name,
                              description: u.email,
                            })),
                          ]}
                          portal
                        />
                      </FormField>
                      <FormField
                        label="Leave manager (optional)"
                        hint="First approver for leave requests"
                      >
                        <FormSelect
                          value={empManagerUserId}
                          onChange={setEmpManagerUserId}
                          placeholder="No manager — HR only"
                          searchPlaceholder="Search managers…"
                          options={[
                            { value: '', label: 'No manager — HR only' },
                            ...crmUsers
                              .filter((u) => u.id !== empUserId)
                              .map((u) => ({
                                value: u.id,
                                label: u.name,
                                description: u.email,
                              })),
                          ]}
                          portal
                        />
                      </FormField>
                      <FormField
                        label="Name"
                        required={!empUserId}
                        hint={empUserId ? 'Auto-filled from CRM user if empty' : undefined}
                      >
                        <FormInput
                          value={empName}
                          onChange={(e) => setEmpName(e.target.value)}
                          placeholder="Employee name"
                          required={!empUserId}
                        />
                      </FormField>
                      <FormField label="Employee code">
                        <FormInput
                          value={empCode}
                          onChange={(e) => setEmpCode(e.target.value)}
                          placeholder="EMP-101"
                        />
                      </FormField>
                      <div className="grid grid-cols-2 gap-2">
                        <FormField
                          label="Shift start"
                          hint="Optional — blank = org policy"
                        >
                          <FormInput
                            type="time"
                            value={empWorkStart}
                            onChange={(e) => setEmpWorkStart(e.target.value)}
                          />
                        </FormField>
                        <FormField label="Shift end">
                          <FormInput
                            type="time"
                            value={empWorkEnd}
                            onChange={(e) => setEmpWorkEnd(e.target.value)}
                          />
                        </FormField>
                      </div>
                      <Button type="submit" size="sm" disabled={savingEmployee}>
                        <Plus className="size-3.5" />
                        {savingEmployee ? 'Saving…' : 'Add employee'}
                      </Button>
                    </form>
                  </Can>
                </CardContent>
              </Card>
            </div>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Devices ({devices.length})</CardTitle>
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                {devices.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No devices yet — add one above.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b">
                          <th className="py-2 pr-2 font-medium">Name</th>
                          <th className="py-2 pr-2 font-medium">Serial</th>
                          <th className="py-2 pr-2 font-medium">Model</th>
                          <th className="py-2 pr-2 font-medium">Location</th>
                          <th className="py-2 pr-2 font-medium">Last seen</th>
                          <th className="py-2 pr-2 font-medium">Status</th>
                          <th className="py-2 font-medium" />
                        </tr>
                      </thead>
                      <tbody>
                        {devices.map((device) => (
                          <tr key={device.id} className="border-b border-border/60">
                            <td className="py-2 pr-2 font-medium">{device.name}</td>
                            <td className="py-2 pr-2 font-mono text-[11px]">
                              {device.serialNumber}
                            </td>
                            <td className="py-2 pr-2">{device.deviceModel ?? '—'}</td>
                            <td className="py-2 pr-2">{device.locationName ?? '—'}</td>
                            <td className="py-2 pr-2">{formatWhen(device.lastSeenAt)}</td>
                            <td className="py-2 pr-2">
                              <Badge variant={device.enabled ? 'success' : 'secondary'}>
                                {device.enabled ? 'Active' : 'Off'}
                              </Badge>
                            </td>
                            <td className="py-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleDeleteDevice(device.id)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Employees ({employees.length})</CardTitle>
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                {employees.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No PIN mappings yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b">
                          <th className="py-2 pr-2 font-medium">PIN</th>
                          <th className="py-2 pr-2 font-medium">Name</th>
                          <th className="py-2 pr-2 font-medium">CRM user</th>
                          <th className="py-2 pr-2 font-medium">Manager</th>
                          <th className="py-2 pr-2 font-medium">Shift</th>
                          <th className="py-2 pr-2 font-medium">Code</th>
                          <th className="py-2 font-medium" />
                        </tr>
                      </thead>
                      <tbody>
                        {employees.map((emp) => (
                          <tr key={emp.id} className="border-b border-border/60">
                            <td className="py-2 pr-2 font-mono">{emp.devicePin}</td>
                            <td className="py-2 pr-2">
                              <div className="flex items-center gap-1.5">
                                <span>{emp.name}</span>
                                {!emp.isActive ? (
                                  <Badge variant="secondary" className="text-[10px]">
                                    Inactive
                                  </Badge>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-2 pr-2">
                              {emp.userEmail ? (
                                <span className="text-muted-foreground">
                                  {emp.userName ?? '—'}
                                  <span className="block text-[10px]">{emp.userEmail}</span>
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="py-2 pr-2 min-w-[160px]">
                              <FormSelect
                                value={emp.managerUserId ?? ''}
                                onChange={(id) => {
                                  void attendanceApi
                                    .updateEmployee(emp.id, {
                                      managerUserId: id || null,
                                    })
                                    .then(() => {
                                      toast.success('Manager updated');
                                      return refresh();
                                    })
                                    .catch((error) =>
                                      toast.error(
                                        error instanceof Error
                                          ? error.message
                                          : 'Update failed',
                                      ),
                                    );
                                }}
                                placeholder="No manager"
                                options={[
                                  { value: '', label: 'No manager' },
                                  ...crmUsers
                                    .filter((u) => u.id !== emp.userId)
                                    .map((u) => ({
                                      value: u.id,
                                      label: u.name,
                                      description: u.email,
                                    })),
                                ]}
                                portal
                              />
                            </td>
                            <td className="py-2 pr-2 min-w-[140px]">
                              <EmployeeShiftEditors
                                employeeId={emp.id}
                                workStartTime={emp.workStartTime ?? ''}
                                workEndTime={emp.workEndTime ?? ''}
                                onSaved={() => void refresh()}
                              />
                            </td>
                            <td className="py-2 pr-2">{emp.employeeCode ?? '—'}</td>
                            <td className="py-2">
                              {emp.isActive ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  title="Deactivate"
                                  onClick={() => void handleDeactivateEmployee(emp.id)}
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleReactivateEmployee(emp.id)}
                                >
                                  Reactivate
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Test punch (without physical device)</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <div className="flex flex-wrap items-end gap-2">
                  <FormField label="Device" className="min-w-[220px]">
                    <FormSelect
                      value={simDeviceId}
                      onChange={setSimDeviceId}
                      placeholder="Select device…"
                      searchPlaceholder="Search devices…"
                      options={[
                        { value: '', label: 'Select device…' },
                        ...devices.map((d) => ({
                          value: d.id,
                          label: d.name,
                          description: d.serialNumber,
                        })),
                      ]}
                      portal
                    />
                  </FormField>
                  <FormField label="PIN" className="w-32">
                    <FormInput
                      value={simPin}
                      onChange={(e) => setSimPin(e.target.value)}
                      placeholder="1001"
                    />
                  </FormField>
                  <Button
                    type="button"
                    size="sm"
                    disabled={simulating || !devices.length}
                    onClick={() => void handleSimulate()}
                  >
                    <Zap className="size-3.5" />
                    {simulating ? 'Sending…' : 'Simulate punch'}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Recent punches</CardTitle>
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                <p className="mb-3 text-xs text-muted-foreground">
                  Manual corrections can be undone (soft-delete, kept for audit).
                  Device punches stay forever.
                </p>
                {punches.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No punches yet. Use Simulate, Add punch (HR), or connect a device.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b">
                          <th className="py-2 pr-2 font-medium">When</th>
                          <th className="py-2 pr-2 font-medium">PIN</th>
                          <th className="py-2 pr-2 font-medium">Employee</th>
                          <th className="py-2 pr-2 font-medium">Source</th>
                          <th className="py-2 pr-2 font-medium">Device</th>
                          <th className="py-2 font-medium" />
                        </tr>
                      </thead>
                      <tbody>
                        {punches.map((punch) => {
                          const isManual = punch.serialNumber === 'MANUAL';
                          return (
                            <tr key={punch.id} className="border-b border-border/60">
                              <td className="py-2 pr-2">{formatWhen(punch.punchedAt)}</td>
                              <td className="py-2 pr-2 font-mono">{punch.devicePin}</td>
                              <td className="py-2 pr-2">{punch.employeeName ?? '—'}</td>
                              <td className="py-2 pr-2">
                                <Badge
                                  variant={isManual ? 'secondary' : 'success'}
                                  className="text-[10px]"
                                >
                                  {isManual ? 'Manual' : 'Device'}
                                </Badge>
                              </td>
                              <td className="py-2 pr-2">
                                {isManual
                                  ? 'Correction'
                                  : (punch.deviceName ?? punch.serialNumber)}
                              </td>
                              <td className="py-2">
                                {isManual ? (
                                  <Can permission={['attendance.manage', 'settings.manage']}>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      disabled={deletingPunchId === punch.id}
                                      onClick={() => void handleDeletePunch(punch)}
                                      aria-label="Delete manual punch"
                                    >
                                      <Trash2 className="size-3.5" />
                                    </Button>
                                  </Can>
                                ) : null}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </PageShell>
  );
}

function EmployeeShiftEditors({
  employeeId,
  workStartTime,
  workEndTime,
  onSaved,
}: {
  employeeId: string;
  workStartTime: string;
  workEndTime: string;
  onSaved: () => void;
}) {
  const [start, setStart] = React.useState(workStartTime);
  const [end, setEnd] = React.useState(workEndTime);

  React.useEffect(() => {
    setStart(workStartTime);
    setEnd(workEndTime);
  }, [workStartTime, workEndTime]);

  async function savePair(nextStart: string, nextEnd: string) {
    if ((nextStart && !nextEnd) || (!nextStart && nextEnd)) {
      toast.error('Set both shift times, or clear both for org policy');
      setStart(workStartTime);
      setEnd(workEndTime);
      return;
    }
    try {
      await attendanceApi.updateEmployee(employeeId, {
        workStartTime: nextStart || null,
        workEndTime: nextEnd || null,
      });
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
      setStart(workStartTime);
      setEnd(workEndTime);
    }
  }

  return (
    <div className="flex items-center gap-1">
      <input
        type="time"
        className="h-8 w-[5.5rem] rounded border bg-background px-1 text-[11px]"
        value={start}
        title="Shift start (blank both = org policy)"
        onChange={(e) => setStart(e.target.value)}
        onBlur={() => {
          if (start === workStartTime && end === workEndTime) return;
          void savePair(start, end);
        }}
      />
      <span className="text-[10px] text-muted-foreground">–</span>
      <input
        type="time"
        className="h-8 w-[5.5rem] rounded border bg-background px-1 text-[11px]"
        value={end}
        title="Shift end (blank both = org policy)"
        onChange={(e) => setEnd(e.target.value)}
        onBlur={() => {
          if (start === workStartTime && end === workEndTime) return;
          void savePair(start, end);
        }}
      />
    </div>
  );
}
