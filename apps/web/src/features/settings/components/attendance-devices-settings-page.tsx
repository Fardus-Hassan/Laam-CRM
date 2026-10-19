'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceConnectionInfo,
  AttendanceDevice,
  AttendanceEmployee,
  AttendancePunch,
} from '@laam/types';
import { ArrowLeft, Plus, RefreshCw, Zap } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTable, useClientPagedRows } from '@/components/data-table';
import { CRM_PAGE_SIZE_OPTIONS } from '@/components/data-table/page-size-options';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { formatAttendanceDateTime } from '@/features/attendance/components/attendance-shared';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  buildDeviceTableColumns,
  buildPinTableColumns,
  buildPunchTableColumns,
} from '@/features/settings/components/attendance-devices-table-columns';
import { cn } from '@/lib/utils';

function formatWhen(iso: string | null | undefined) {
  return formatAttendanceDateTime(iso);
}

export function AttendanceDevicesSettingsPage() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [connection, setConnection] = React.useState<AttendanceConnectionInfo | null>(null);
  const [devices, setDevices] = React.useState<AttendanceDevice[]>([]);
  const [employees, setEmployees] = React.useState<AttendanceEmployee[]>([]);
  const [employeesTotal, setEmployeesTotal] = React.useState(0);
  const [pinPage, setPinPage] = React.useState(1);
  const [pinPageSize, setPinPageSize] = React.useState(25);
  const [pinQuery, setPinQuery] = React.useState('');
  const [debouncedPinQuery, setDebouncedPinQuery] = React.useState('');
  const [punches, setPunches] = React.useState<AttendancePunch[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [savingDevice, setSavingDevice] = React.useState(false);

  const [name, setName] = React.useState('');
  const [shortName, setShortName] = React.useState('');
  const [serialNumber, setSerialNumber] = React.useState('');
  const [deviceModel, setDeviceModel] = React.useState('');
  const [locationName, setLocationName] = React.useState('');
  const [editingDevice, setEditingDevice] = React.useState<AttendanceDevice | null>(
    null,
  );

  const [simDeviceId, setSimDeviceId] = React.useState('');
  const [simPin, setSimPin] = React.useState('');
  const [simulating, setSimulating] = React.useState(false);
  const [deletingPunchId, setDeletingPunchId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedPinQuery(pinQuery.trim()), 280);
    return () => window.clearTimeout(t);
  }, [pinQuery]);

  React.useEffect(() => {
    setPinPage(1);
  }, [debouncedPinQuery]);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [c, d, p] = await Promise.all([
        attendanceApi.connection(),
        attendanceApi.listDevices(),
        attendanceApi.listPunches({ limit: 40 }),
      ]);
      setConnection(c);
      setDevices(d);
      setPunches(p);
      setSimDeviceId((prev) => prev || d[0]?.id || '');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshPins = React.useCallback(async () => {
    try {
      const result = await attendanceApi.listEmployeesPaged({
        status: 'active',
        q: debouncedPinQuery || undefined,
        page: pinPage,
        pageSize: pinPageSize,
        sortBy: 'name',
        sortDir: 'asc',
      });
      setEmployees(result.items);
      setEmployeesTotal(result.total);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load PINs');
    }
  }, [debouncedPinQuery, pinPage, pinPageSize]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    void refreshPins();
  }, [refreshPins]);

  function fillDeviceForm(device: AttendanceDevice | null) {
    setEditingDevice(device);
    setName(device?.name ?? '');
    setShortName(device?.shortName ?? '');
    setSerialNumber(device?.serialNumber ?? '');
    setDeviceModel(device?.deviceModel ?? '');
    setLocationName(device?.locationName ?? '');
  }

  async function handleSaveDevice(event: React.FormEvent) {
    event.preventDefault();
    setSavingDevice(true);
    try {
      const payload = {
        name: name.trim(),
        shortName: shortName.trim() || null,
        serialNumber: serialNumber.trim(),
        deviceModel: deviceModel.trim() || null,
        locationName: locationName.trim() || null,
        brandName: 'ZKTeco',
        enabled: true,
      };
      if (editingDevice) {
        await attendanceApi.updateDevice(editingDevice.id, payload);
        toast.success('Device updated');
      } else {
        await attendanceApi.createDevice(payload);
        toast.success('Device added');
      }
      fillDeviceForm(null);
      await refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : editingDevice
            ? 'Failed to update device'
            : 'Failed to add device',
      );
    } finally {
      setSavingDevice(false);
    }
  }

  const handleDeleteDevice = React.useCallback(
    async (id: string) => {
      const ok = await confirm({
        title: 'Remove this device?',
        description: 'It will be removed from CRM. Punches already saved stay in history.',
        confirmLabel: 'Remove device',
        destructive: true,
      });
      if (!ok) return;
      try {
        await attendanceApi.deleteDevice(id);
        toast.success('Device removed');
        await refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Delete failed');
      }
    },
    [confirm, refresh],
  );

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

  const handleDeletePunch = React.useCallback(
    async (punch: AttendancePunch) => {
      if (punch.serialNumber !== 'MANUAL') {
        toast.error('Only manual correction punches can be deleted');
        return;
      }
      const ok = await confirm({
        title: 'Delete manual punch?',
        description: `Undo punch for ${punch.employeeName ?? punch.devicePin} at ${formatWhen(punch.punchedAt)}.`,
        confirmLabel: 'Delete punch',
        destructive: true,
      });
      if (!ok) return;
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
    },
    [confirm, refresh],
  );

  const devicesPaged = useClientPagedRows(devices, { initialPageSize: 10 });
  const punchesPaged = useClientPagedRows(punches, { initialPageSize: 10 });

  const deviceColumns = React.useMemo(
    () =>
      buildDeviceTableColumns({
        onEdit: (device) => fillDeviceForm(device),
        onDelete: (id) => void handleDeleteDevice(id),
        formatWhen,
      }),
    [handleDeleteDevice],
  );

  const pinColumns = React.useMemo(() => buildPinTableColumns(), []);

  const punchColumns = React.useMemo(
    () =>
      buildPunchTableColumns({
        deletingPunchId,
        onDelete: (punch) => void handleDeletePunch(punch),
        formatWhen,
      }),
    [deletingPunchId, handleDeletePunch],
  );

  return (
    <PageShell
      title="Attendance devices"
      description="Register ZKTeco devices and receive ADMS punches. Manage people and PINs in Employees."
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
                  <CardTitle className="text-sm">
                    {editingDevice ? 'Edit device' : 'Add device'}
                  </CardTitle>
                </CardHeader>
                <CardContent className={ORDER_SECTION_BODY_CLASS}>
                  <Can permission="settings.manage">
                    <form className="space-y-3" onSubmit={(e) => void handleSaveDevice(e)}>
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
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" size="sm" disabled={savingDevice}>
                          <Plus className="size-3.5" />
                          {savingDevice
                            ? 'Saving…'
                            : editingDevice
                              ? 'Save changes'
                              : 'Add device'}
                        </Button>
                        {editingDevice ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={savingDevice}
                            onClick={() => fillDeviceForm(null)}
                          >
                            Cancel
                          </Button>
                        ) : null}
                      </div>
                    </form>
                  </Can>
                </CardContent>
              </Card>

              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">Employee PINs</CardTitle>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                  <p className="text-sm text-muted-foreground">
                    People are managed in one place. Add or edit staff (PIN, photo,
                    CRM login) from Employees — this page is for devices and punch
                    testing only.
                  </p>
                  <Button asChild size="sm">
                    <Link href="/dashboard/hr/employees">
                      Open Employees
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </div>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Devices ({devices.length})</CardTitle>
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                <CrmDataTable
                  columns={deviceColumns}
                  data={devicesPaged.pageRows}
                  getRowId={(row) => row.id}
                  emptyMessage="No devices yet — add one above."
                  minTableWidth={640}
                  density="compact"
                  entityLabel="devices"
                  enableRowSelection={false}
                  showToolbar={false}
                  page={devicesPaged.page}
                  pageSize={devicesPaged.pageSize}
                  total={devicesPaged.total}
                  pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                  onPageChange={devicesPaged.setPage}
                  onPageSizeChange={devicesPaged.setPageSize}
                  showPagination={devicesPaged.showPagination}
                />
              </CardContent>
            </Card>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">
                    Active PINs ({employeesTotal})
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="h-8 w-48"
                      value={pinQuery}
                      onChange={(e) => setPinQuery(e.target.value)}
                      placeholder="Search name / PIN…"
                    />
                    <Button asChild size="sm" variant="outline">
                      <Link href="/dashboard/hr/employees">Manage in Employees</Link>
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                <CrmDataTable
                  columns={pinColumns}
                  data={employees}
                  getRowId={(row) => row.id}
                  emptyMessage="No employees yet. Add people from Employees first."
                  minTableWidth={480}
                  density="compact"
                  entityLabel="PINs"
                  enableRowSelection={false}
                  showToolbar={false}
                  page={pinPage}
                  pageSize={pinPageSize}
                  total={employeesTotal}
                  pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                  onPageChange={setPinPage}
                  onPageSizeChange={(size) => {
                    setPinPageSize(size);
                    setPinPage(1);
                  }}
                  showPagination={employeesTotal > pinPageSize}
                />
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
                <CrmDataTable
                  columns={punchColumns}
                  data={punchesPaged.pageRows}
                  getRowId={(row) => row.id}
                  emptyMessage="No punches yet. Use Simulate, Add punch (HR), or connect a device."
                  minTableWidth={720}
                  density="compact"
                  entityLabel="punches"
                  enableRowSelection={false}
                  showToolbar={false}
                  page={punchesPaged.page}
                  pageSize={punchesPaged.pageSize}
                  total={punchesPaged.total}
                  pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                  onPageChange={punchesPaged.setPage}
                  onPageSizeChange={punchesPaged.setPageSize}
                  showPagination={punchesPaged.showPagination}
                />
              </CardContent>
            </Card>
          </>
        )}
      </div>
      {confirmDialog}
    </PageShell>
  );
}
