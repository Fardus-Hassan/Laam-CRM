'use client';

import * as React from 'react';
import Link from 'next/link';
import type { AttendancePolicy } from '@laam/types';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AttendancePolicyCard } from '@/features/attendance/components/attendance-shared';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { SelfServiceSettingsCard } from '@/features/self-service/components/self-service-settings-card';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

export function AttendanceSetupPage() {
  const { can } = usePermissions();
  const canEdit = can('attendance.manage') || can('settings.manage');

  const [policy, setPolicy] = React.useState<AttendancePolicy | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const next = await attendanceApi.getPolicy();
      setPolicy(next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load policy');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleSave(next: AttendancePolicy) {
    setSaving(true);
    try {
      const saved = await attendanceApi.savePolicy(next);
      setPolicy(saved);
      toast.success('Attendance policy saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageShell
      title="Attendance setup"
      description="Configure office shift hours, grace times, and weekends. Times always use Bangladesh (AM/PM)."
      breadcrumbs={[
        { label: 'Settings', href: '/dashboard/settings' },
        { label: 'Attendance setup' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/hr/attendance">
              <ArrowLeft className="size-3.5" />
              Back to attendance
            </Link>
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/settings/integrations/attendance-devices">
              Devices & PIN map
            </Link>
          </Button>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <Can permission={['attendance.manage', 'settings.manage']}>
              <AttendancePolicyCard
                policy={policy}
                canEdit={canEdit}
                saving={saving}
                onSave={handleSave}
              />
              <SelfServiceSettingsCard canEdit={canEdit} />
            </Can>

            {!canEdit ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'py-6')}>
                  <p className="text-sm text-muted-foreground">
                    You can view attendance, but only managers can edit shift policy.
                  </p>
                </CardContent>
              </Card>
            ) : null}

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Related setup</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Register biometric devices and map employee PINs to CRM users so Team/Role
                  filters and My attendance work.
                </p>
                <Button type="button" size="sm" variant="outline" asChild>
                  <Link href="/dashboard/settings/integrations/attendance-devices">
                    Open devices & PIN map
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </PageShell>
  );
}
