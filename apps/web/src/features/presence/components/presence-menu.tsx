'use client';

import * as React from 'react';
import type { StaffPresence } from '@laam/types';
import { Users } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { presenceApi } from '@/features/presence/api/presence-api';
import { openPresenceStream } from '@/features/presence/lib/presence-stream';
import { formatNotificationTime } from '@/lib/format-relative-time';
import { cn } from '@/lib/utils';

function seenLabel(person: StaffPresence, now: number) {
  if (person.status === 'online') return 'Online';
  if (person.status === 'away') return 'Away';
  if (!person.lastSeenAt) return 'Offline';
  const age = now - new Date(person.lastSeenAt).getTime();
  if (age < 60_000) return 'Just now';
  return formatNotificationTime(person.lastSeenAt);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}

export function PresenceMenu({ className }: { className?: string }) {
  const [people, setPeople] = React.useState<StaffPresence[]>([]);
  const [query, setQuery] = React.useState('');
  const [now, setNow] = React.useState(() => Date.now());

  React.useEffect(() => {
    const ac = new AbortController();
    let retryTimer = 0;
    let attempt = 0;

    async function connect() {
      try {
        attempt = 0;
        await openPresenceStream({
          signal: ac.signal,
          onPeople: (next) => setPeople(next),
        });
      } catch {
        // reconnect below
      }
      if (ac.signal.aborted) return;
      attempt += 1;
      const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 4));
      retryTimer = window.setTimeout(() => void connect(), delay);
    }

    void connect();
    void presenceApi.list().then(setPeople).catch(() => undefined);
    const clock = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      ac.abort();
      window.clearTimeout(retryTimer);
      window.clearInterval(clock);
    };
  }, []);

  const needle = query.trim().toLowerCase();
  const visible = needle
    ? people.filter((person) => {
        const code = person.employeeCode?.toLowerCase() ?? '';
        return (
          person.name.toLowerCase().includes(needle) ||
          person.email.toLowerCase().includes(needle) ||
          code.includes(needle)
        );
      })
    : people;
  const onlineCount = people.filter((person) => person.status === 'online').length;
  const awayCount = people.filter((person) => person.status === 'away').length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn('relative size-9 shrink-0 rounded-lg', className)}
          aria-label={`People online, ${onlineCount}`}
        >
          <Users className="size-5" />
          {onlineCount > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-semibold text-white">
              {onlineCount > 9 ? '9+' : onlineCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0">
        <div className="border-b px-3 py-2">
          <p className="text-sm font-medium">Team</p>
          <p className="text-xs text-muted-foreground">
            {onlineCount} online{awayCount ? ` · ${awayCount} away` : ''}
          </p>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.stopPropagation()}
            placeholder="Search name or employee ID"
            className="mt-2 h-8 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Search people"
          />
        </div>
        <div className="max-h-96 overflow-y-auto p-1">
          {visible.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">No one matches</p>
          ) : (
            visible.map((person) => (
              <div key={person.id} className="flex items-center gap-2.5 rounded-md px-2 py-2">
                <span className="relative shrink-0">
                  <Avatar className="size-9">
                    {person.avatarUrl ? <AvatarImage src={person.avatarUrl} alt="" /> : null}
                    <AvatarFallback className="text-xs">{initials(person.name)}</AvatarFallback>
                  </Avatar>
                  <span
                    className={cn(
                      'absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-popover',
                      person.status === 'online' && 'bg-emerald-500',
                      person.status === 'away' && 'bg-amber-500',
                      person.status === 'offline' && 'bg-muted-foreground/40',
                    )}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{person.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {person.roleLabel}
                    {person.employeeCode ? ` · ${person.employeeCode}` : ''}
                  </span>
                </span>
                <span
                  className={cn(
                    'max-w-20 shrink-0 text-right text-[11px]',
                    person.status === 'online' && 'text-emerald-600',
                    person.status === 'away' && 'text-amber-600',
                    person.status === 'offline' && 'text-muted-foreground',
                  )}
                >
                  {seenLabel(person, now)}
                </span>
              </div>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
