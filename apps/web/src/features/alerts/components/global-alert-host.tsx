'use client';

import * as React from 'react';
import type { GlobalAlert } from '@laam/types';
import { FileText, Megaphone, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { alertsApi } from '@/features/alerts/api/alerts-api';
import { cn } from '@/lib/utils';

function remainingLabel(endsAt: string, now: number): string | null {
  const left = new Date(endsAt).getTime() - now;
  if (left <= 0) return '0:00';
  const total = Math.ceil(left / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function GlobalAlertHost() {
  const [alert, setAlert] = React.useState<GlobalAlert | null>(null);
  const [now, setNow] = React.useState(() => Date.now());

  const load = React.useCallback(() => {
    void alertsApi.active().then(setAlert).catch(() => setAlert(null));
  }, []);

  React.useEffect(() => {
    load();
    const poll = window.setInterval(load, 8000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, [load]);

  const expired =
    alert?.endsAt != null && new Date(alert.endsAt).getTime() <= now;
  const visible = alert && !expired ? alert : null;
  const images = visible?.attachments.filter((item) => item.kind === 'image') ?? [];
  const files = visible?.attachments.filter((item) => item.kind === 'file') ?? [];
  const notice = visible?.kind === 'notice';

  async function closeSelf() {
    if (!visible) return;
    await alertsApi.dismiss(visible.id);
    setAlert(null);
    load();
  }

  async function endAll() {
    if (!visible) return;
    await alertsApi.end(visible.id);
    setAlert(null);
  }

  if (!visible) return null;

  const canSelfClose = visible.dismissMode === 'self';
  const canEnd = visible.canEndForEveryone && visible.dismissMode !== 'self';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4">
      <div
        role="dialog"
        aria-modal
        aria-labelledby="global-alert-title"
        className={cn(
          'max-h-[min(90vh,40rem)] w-full max-w-lg overflow-y-auto rounded-xl border bg-card p-5 shadow-xl',
          notice ? 'border-sky-500/40' : 'border-amber-500/50',
        )}
      >
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full',
              notice ? 'bg-sky-500/15 text-sky-600' : 'bg-amber-500/15 text-amber-600',
            )}
          >
            <Megaphone className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {notice ? 'Notice' : 'Alert'}
              {visible.endsAt ? ` · ${remainingLabel(visible.endsAt, now)}` : ''}
            </p>
            <h2 id="global-alert-title" className="text-base font-semibold">
              {visible.title}
            </h2>
          </div>
          {canSelfClose ? (
            <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Close" onClick={() => void closeSelf()}>
              <X className="size-4" />
            </Button>
          ) : null}
        </div>

        <div
          className="alert-body mt-3 space-y-2 text-sm leading-relaxed [&_a]:text-primary [&_a]:underline [&_h3]:text-base [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_s]:line-through [&_strike]:line-through [&_ul]:list-disc [&_ul]:pl-5"
          dangerouslySetInnerHTML={{ __html: visible.bodyHtml }}
        />

        {images.length ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {images.map((image) => (
              <a key={image.url} href={image.url} target="_blank" rel="noopener noreferrer">
                <img src={image.url} alt={image.name} className="h-32 w-full rounded-md border object-cover" />
              </a>
            ))}
          </div>
        ) : null}

        {files.length ? (
          <ul className="mt-3 space-y-1">
            {files.map((file) => (
              <li key={file.url}>
                <a
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-primary underline"
                >
                  <FileText className="size-3.5" />
                  {file.name}
                </a>
              </li>
            ))}
          </ul>
        ) : null}

        <p className="mt-3 text-[11px] text-muted-foreground">From {visible.createdByName}</p>

        {canEnd ? (
          <div className="mt-4 flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => void endAll()}>
              Close for everyone
            </Button>
          </div>
        ) : null}
        {visible.dismissMode === 'locked' && !canEnd ? (
          <p className="mt-4 text-xs text-muted-foreground">
            {visible.endsAt
              ? 'This stays on screen until the timer ends.'
              : 'This stays on screen until it is ended from Alerts.'}
          </p>
        ) : null}
        {visible.dismissMode === 'publisher' && !canEnd ? (
          <p className="mt-4 text-xs text-muted-foreground">
            Only the person who sent this can close it for everyone.
          </p>
        ) : null}
      </div>
    </div>
  );
}
