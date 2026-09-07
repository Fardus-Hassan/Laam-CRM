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
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function formatWhen(iso: string | null | undefined) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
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
  const [empDept, setEmpDept] = React.useState('');
  const [empUserId, setEmpUserId] = React.useState('');
  const [crmUsers, setCrmUsers] = React.useState<
    Array<{ id: string; name: string; email: string; status: string }>
  >([]);

  const [simDeviceId, setSimDeviceId] = React.useState('');
  const [simPin, setSimPin] = React.useState('');
  const [simulating, setSimulating] = React.useState(false);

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
    setSavingEmployee(true);
    try {
      const linked = crmUsers.find((u) => u.id === empUserId);
      await attendanceApi.createEmployee({
        devicePin: empPin.trim(),
        name: empName.trim() || linked?.name || null,
        employeeCode: empCode.trim() || null,
        department: empDept.trim() || null,
        userId: empUserId || null,
      });
      toast.success('Employee mapped');
      setEmpPin('');
      setEmpName('');
      setEmpCode('');
      setEmpDept('');
      setEmpUserId('');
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

  async function handleDeleteEmployee(id: string) {
    if (!window.confirm('Remove this employee mapping?')) return;
    try {
      await attendanceApi.deleteEmployee(id);
      toast.success('Employee removed');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Delete failed');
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
                        <select
                          className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                          value={empUserId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setEmpUserId(id);
                            const linked = crmUsers.find((u) => u.id === id);
                            if (linked && !empName.trim()) setEmpName(linked.name);
                          }}
                        >
                          <option value="">No CRM user — attendance only</option>
                          {crmUsers.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} ({u.email})
                            </option>
                          ))}
                        </select>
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
                      <FormField label="Department">
                        <FormInput
                          value={empDept}
                          onChange={(e) => setEmpDept(e.target.value)}
                          placeholder="Sales"
                        />
                      </FormField>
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
                    <table className="w-full min-w-[560px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b">
                          <th className="py-2 pr-2 font-medium">PIN</th>
                          <th className="py-2 pr-2 font-medium">Name</th>
                          <th className="py-2 pr-2 font-medium">CRM user</th>
                          <th className="py-2 pr-2 font-medium">Code</th>
                          <th className="py-2 pr-2 font-medium">Dept</th>
                          <th className="py-2 font-medium" />
                        </tr>
                      </thead>
                      <tbody>
                        {employees.map((emp) => (
                          <tr key={emp.id} className="border-b border-border/60">
                            <td className="py-2 pr-2 font-mono">{emp.devicePin}</td>
                            <td className="py-2 pr-2">{emp.name}</td>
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
                            <td className="py-2 pr-2">{emp.employeeCode ?? '—'}</td>
                            <td className="py-2 pr-2">{emp.department ?? '—'}</td>
                            <td className="py-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleDeleteEmployee(emp.id)}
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
                <CardTitle className="text-sm">Test punch (without physical device)</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <div className="flex flex-wrap items-end gap-2">
                  <FormField label="Device" className="min-w-[180px]">
                    <select
                      className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                      value={simDeviceId}
                      onChange={(e) => setSimDeviceId(e.target.value)}
                    >
                      <option value="">Select…</option>
                      {devices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.serialNumber})
                        </option>
                      ))}
                    </select>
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
                {punches.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No punches yet. Use Simulate or connect a device.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b">
                          <th className="py-2 pr-2 font-medium">When</th>
                          <th className="py-2 pr-2 font-medium">PIN</th>
                          <th className="py-2 pr-2 font-medium">Employee</th>
                          <th className="py-2 pr-2 font-medium">Device</th>
                          <th className="py-2 pr-2 font-medium">Location</th>
                        </tr>
                      </thead>
                      <tbody>
                        {punches.map((punch) => (
                          <tr key={punch.id} className="border-b border-border/60">
                            <td className="py-2 pr-2">{formatWhen(punch.punchedAt)}</td>
                            <td className="py-2 pr-2 font-mono">{punch.devicePin}</td>
                            <td className="py-2 pr-2">{punch.employeeName ?? '—'}</td>
                            <td className="py-2 pr-2">{punch.deviceName ?? punch.serialNumber}</td>
                            <td className="py-2 pr-2">{punch.locationName ?? '—'}</td>
                          </tr>
                        ))}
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
