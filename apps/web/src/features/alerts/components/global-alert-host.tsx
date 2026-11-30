'use client';

import * as React from 'react';
import type { GlobalAlert } from '@laam/types';
import { FileText, Megaphone, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { alertsApi } from '@/features/alerts/api/alerts-api';
import { AlertCountdown } from '@/features/alerts/components/alert-clock';
import { openGlobalAlertStream } from '@/features/alerts/lib/alert-stream';
import { cn } from '@/lib/utils';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

export function GlobalAlertHost() {
  const [alert, setAlert] = React.useState<GlobalAlert | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const expiredId = React.useRef<string | null>(null);

  const load = React.useCallback(() => {
    void alertsApi.active().then(setAlert).catch(() => setAlert(null));
  }, []);

  React.useEffect(() => {
    const ac = new AbortController();
    let retryTimer = 0;
    let attempt = 0;

    async function connect() {
      try {
        attempt = 0;
        await openGlobalAlertStream({
          signal: ac.signal,
          onAlert: (next) => setAlert(next),
        });
      } catch {
        // reconnect below
      }
      if (ac.signal.aborted) return;
      attempt += 1;
      const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 4));
      retryTimer = window.setTimeout(() => void connect(), delay);
    }

    const startId = window.setTimeout(() => {
      void connect();
      load();
    }, 2000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      ac.abort();
      window.clearTimeout(startId);
      window.clearTimeout(retryTimer);
      window.clearInterval(clock);
    };
  }, [load]);

  const expired = alert?.endsAt != null && new Date(alert.endsAt).getTime() <= now;
  const visible = alert && !expired ? alert : null;

  React.useEffect(() => {
    if (!alert?.endsAt || new Date(alert.endsAt).getTime() > now) return;
    if (expiredId.current === alert.id) return;
    expiredId.current = alert.id;
    load();
  }, [alert, now, load]);

  React.useEffect(() => {
    if (!visible) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      event.preventDefault();
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) {
        root.focus();
        return;
      }
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey
        ? items[(index <= 0 ? items.length : index) - 1]
        : items[index === -1 || index >= items.length - 1 ? 0 : index + 1];
      next?.focus();
    }

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      previous?.focus();
    };
  }, [visible]);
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
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby="global-alert-title"
        className={cn(
          'outline-none',
          'max-h-[min(90vh,40rem)] w-full max-w-lg overflow-y-auto rounded-xl border bg-card p-5 shadow-xl',
          notice ? 'border-sky-500/40' : 'border-amber-500/50',
        )}
      >
        <div className="flex flex-wrap items-start gap-3">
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
            </p>
            <h2 id="global-alert-title" className="text-base font-semibold">
              {visible.title}
            </h2>
          </div>
          {visible.endsAt ? <AlertCountdown endsAt={visible.endsAt} now={now} size={84} /> : null}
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
