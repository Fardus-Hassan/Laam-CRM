'use client';

import type {
  EmployeeGender,
  ProfileChangeItem,
  ProfileChangeRequestStatus,
  ProfileChangeWarning,
  SelfServiceFieldMode,
} from '@laam/types';
import { SELF_SERVICE_FIELD_LABELS } from '@laam/types';
import { AlertTriangle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';

export const GENDER_LABELS: Record<EmployeeGender, string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
  prefer_not_to_say: 'Prefer not to say',
};

export const FIELD_MODE_LABELS: Record<SelfServiceFieldMode, string> = {
  direct: 'Employee can edit',
  locked: 'Locked (HR only)',
};

export function ProfileRequestStatusBadge({
  status,
}: {
  status: ProfileChangeRequestStatus;
}) {
  if (status === 'applied') {
    return (
      <Badge variant="success" className="text-[10px]">
        Updated
      </Badge>
    );
  }
  if (status === 'approved') {
    return (
      <Badge variant="success" className="text-[10px]">
        Approved
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge variant="destructive" className="text-[10px]">
        Rejected
      </Badge>
    );
  }
  if (status === 'hr_updated') {
    return (
      <Badge variant="outline" className="text-[10px]">
        Updated by HR
      </Badge>
    );
  }
  if (status === 'cancelled') {
    return (
      <Badge variant="outline" className="text-[10px] text-muted-foreground">
        Cancelled
      </Badge>
    );
  }
  return (
    <Badge
      variant="secondary"
      className="bg-amber-500/15 text-[10px] text-amber-800 dark:text-amber-200"
    >
      Waiting for HR
    </Badge>
  );
}

function displayValue(field: ProfileChangeItem['field'], value: string | null) {
  if (!value) return <span className="text-muted-foreground">empty</span>;
  if (field === 'gender') {
    return GENDER_LABELS[value as EmployeeGender] ?? value;
  }
  if (field === 'employmentType') {
    return value.replace('_', ' ').replace(/^./, (c) => c.toUpperCase());
  }
  if (field === 'photo') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={value}
        alt="Photo"
        className="inline-block size-10 rounded-md border object-cover align-middle"
      />
    );
  }
  return value;
}

export function ProfileChangeList({ changes }: { changes: ProfileChangeItem[] }) {
  return (
    <ul className="space-y-1">
      {changes.map((c) => (
        <li key={c.field} className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium">{SELF_SERVICE_FIELD_LABELS[c.field]}:</span>
          <span className="line-through opacity-70">{displayValue(c.field, c.from)}</span>
          <span aria-hidden>→</span>
          <span>{displayValue(c.field, c.to)}</span>
        </li>
      ))}
    </ul>
  );
}

export function ProfileWarningList({ warnings }: { warnings: ProfileChangeWarning[] }) {
  if (!warnings.length) return null;
  return (
    <ul className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5">
      {warnings.map((w) => (
        <li
          key={`${w.field}:${w.kind}`}
          className="flex flex-wrap items-center gap-1.5 text-[11px] text-amber-900 dark:text-amber-100"
        >
          <AlertTriangle className="size-3 shrink-0" aria-hidden />
          <span className="font-medium">{SELF_SERVICE_FIELD_LABELS[w.field]}:</span>
          {w.kind === 'locked' ? (
            <span>now locked for self-service</span>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-1">
              changed since the request — now {displayValue(w.field, w.current)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function formatRequestTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}
