'use client';

import * as React from 'react';
import type { TenantUser } from '@laam/types';
import { Check, Search } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { cn } from '@/lib/utils';

export type OrderAssignResult = {
  employeeName: string;
  employeeUserId?: string;
};

type OrderAssignSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAssign: (result: OrderAssignResult) => void | Promise<void>;
  currentAgentName?: string;
  currentAgentUserId?: string;
};

type AgentOption = {
  value: string;
  userId?: string;
  name: string;
  email?: string;
  isCurrent: boolean;
};

const PAGE_SIZE = 20;

export function OrderAssignSheet({
  open,
  onOpenChange,
  onAssign,
  currentAgentName,
  currentAgentUserId,
}: OrderAssignSheetProps) {
  const [selectedKey, setSelectedKey] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [users, setUsers] = React.useState<TenantUser[]>([]);
  const [hasMore, setHasMore] = React.useState(false);
  const [nextOffset, setNextOffset] = React.useState<number | undefined>(0);
  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = React.useRef(false);

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  React.useEffect(() => {
    if (!open) return;
    setSelectedKey(
      currentAgentUserId
        ? `u:${currentAgentUserId}`
        : currentAgentName
          ? `n:${currentAgentName}`
          : '',
    );
    setQuery('');
    setDebouncedQuery('');
    setUsers([]);
    setHasMore(false);
    setNextOffset(0);
  }, [open, currentAgentName, currentAgentUserId]);

  const loadPage = React.useCallback(
    async (offset: number, q: string, append: boolean) => {
      if (append) {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const page = await rbacApi.listUsersPage({
          q: q || undefined,
          status: 'active',
          offset,
          limit: PAGE_SIZE,
        });
        setUsers((prev) => {
          if (!append) return page.items;
          const seen = new Set(prev.map((u) => u.id));
          return [...prev, ...page.items.filter((u) => !seen.has(u.id))];
        });
        setHasMore(page.hasMore);
        setNextOffset(page.nextOffset);
      } catch {
        if (!append) {
          toast.error('Failed to load team members');
          setUsers([]);
          setHasMore(false);
          setNextOffset(undefined);
        }
      } finally {
        if (append) {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        } else {
          setLoading(false);
        }
      }
    },
    [],
  );

  React.useEffect(() => {
    if (!open) return;
    void loadPage(0, debouncedQuery, false);
  }, [open, debouncedQuery, loadPage]);

  const loadMore = React.useCallback(() => {
    if (!hasMore || nextOffset == null || loading || loadingMoreRef.current) return;
    void loadPage(nextOffset, debouncedQuery, true);
  }, [hasMore, nextOffset, loading, debouncedQuery, loadPage]);

  React.useEffect(() => {
    const root = scrollRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || !hasMore || !open) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore();
      },
      { root, rootMargin: '48px', threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, open, loadMore, users.length]);

  const options = React.useMemo((): AgentOption[] => {
    const base: AgentOption[] = users.map((u) => ({
      value: `u:${u.id}`,
      userId: u.id,
      name: u.name,
      email: u.email || undefined,
      isCurrent: Boolean(
        (currentAgentUserId && u.id === currentAgentUserId) ||
          (!currentAgentUserId &&
            currentAgentName &&
            u.name === currentAgentName),
      ),
    }));
    if (
      currentAgentName &&
      !debouncedQuery &&
      !base.some(
        (o) =>
          o.userId === currentAgentUserId ||
          (!currentAgentUserId && o.name === currentAgentName),
      )
    ) {
      base.unshift({
        value: currentAgentUserId
          ? `u:${currentAgentUserId}`
          : `n:${currentAgentName}`,
        userId: currentAgentUserId,
        name: currentAgentName,
        isCurrent: true,
      });
    }
    return base;
  }, [users, currentAgentName, currentAgentUserId, debouncedQuery]);

  async function handleSubmit() {
    const option = options.find((o) => o.value === selectedKey);
    if (!option) return;
    setSaving(true);
    try {
      await onAssign({
        employeeName: option.name,
        employeeUserId: option.userId,
      });
      onOpenChange(false);
      setSelectedKey('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 border-l p-0 sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle>Assign agent</SheetTitle>
          <SheetDescription>
            Pick a team member for this order. Scroll for more.
          </SheetDescription>
        </SheetHeader>
        <SheetBody className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or email…"
              className="pl-8"
              autoComplete="off"
            />
          </div>
          <FormField label="Team member" className="flex min-h-0 flex-1 flex-col gap-2">
            {loading && users.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">
                Loading team members…
              </p>
            ) : options.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {debouncedQuery
                  ? 'No members match that search.'
                  : 'No active users found. Add team members in Settings → Users.'}
              </p>
            ) : (
              <div
                ref={scrollRef}
                role="listbox"
                aria-label="Team members"
                className="custom-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto rounded-lg border border-border/70 p-1"
              >
                {options.map((option) => {
                  const selected = selectedKey === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => setSelectedKey(option.value)}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors',
                        selected
                          ? 'bg-primary/10 text-foreground'
                          : 'hover:bg-muted/60 text-foreground',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border',
                          selected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-muted-foreground/40',
                        )}
                      >
                        {selected ? (
                          <Check className="size-2.5" strokeWidth={3} />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">
                          {option.name}
                          {option.isCurrent ? (
                            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                              (current)
                            </span>
                          ) : null}
                        </span>
                        {option.email ? (
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                            {option.email}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
                {hasMore ? (
                  <div
                    ref={sentinelRef}
                    className="flex h-8 items-center justify-center text-[11px] text-muted-foreground"
                  >
                    {loadingMore ? 'Loading…' : 'Scroll for more'}
                  </div>
                ) : null}
              </div>
            )}
          </FormField>
        </SheetBody>
        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!selectedKey || saving || loading}
            onClick={() => void handleSubmit()}
          >
            Assign
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
