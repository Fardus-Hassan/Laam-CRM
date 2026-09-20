import { Suspense } from 'react';

import { EmployeeProfilePage } from '@/features/employees/components/employee-profile-page';

export default async function EmployeeProfileRoutePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
      <EmployeeProfilePage employeeId={id} />
    </Suspense>
  );
}
