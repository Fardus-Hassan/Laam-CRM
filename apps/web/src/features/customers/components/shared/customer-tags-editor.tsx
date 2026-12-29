'use client';

import * as React from 'react';
import { Tag } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ordersApi } from '@/features/orders/api/orders-api';
import { cn } from '@/lib/utils';

const MAX_TAGS = 20;

type TagOption = { value: string; label: string };

type CustomerTagsEditorProps = {
  tags: string[];
  disabled?: boolean;
  onSave: (tags: string[]) => Promise<void>;
  className?: string;
  compact?: boolean;
};

function sameTags(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const left = [...a].map((tag) => tag.toLowerCase()).sort();
  const right = [...b].map((tag) => tag.toLowerCase()).sort();
  return left.every((tag, index) => tag === right[index]);
}

/** Pick several org tags, then save them together. */
export function CustomerTagsEditor({
  tags,
  disabled,
  onSave,
  className,
  compact,
}: CustomerTagsEditorProps) {
  const [options, setOptions] = React.useState<TagOption[]>([]);
  const [loadingOptions, setLoadingOptions] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<string[]>(tags);

  React.useEffect(() => {
    setDraft(tags);
  }, [tags]);

  React.useEffect(() => {
    let cancelled = false;
    setLoadingOptions(true);
    void ordersApi
      .getFormOptions()
      .then((opts) => {
        if (cancelled) return;
        const next = (opts.customerTags ?? []).map((t) => ({
          value: t.label,
          label: t.label,
        }));
        for (const tag of tags) {
          if (!next.some((option) => option.value.toLowerCase() === tag.toLowerCase())) {
            next.push({ value: tag, label: tag });
          }
        }
        setOptions(next);
      })
      .catch(() => {
        if (!cancelled) setOptions([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tags]);

  const selected = React.useMemo(
    () => new Set(draft.map((tag) => tag.toLowerCase())),
    [draft],
  );
  const dirty = !sameTags(draft, tags);

  function toggle(label: string) {
    const key = label.toLowerCase();
    setDraft((current) => {
      if (current.some((tag) => tag.toLowerCase() === key)) {
        return current.filter((tag) => tag.toLowerCase() !== key);
      }
      if (current.length >= MAX_TAGS) {
        toast.error(`Max ${MAX_TAGS} tags`);
        return current;
      }
      return [...current, label];
    });
  }

  async function apply() {
    if (!dirty) {
      setOpen(false);
      return;
    }
    setBusy(true);
    try {
      await onSave(draft);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  const checklist = (
    <div className="space-y-2">
      {loadingOptions ? (
        <p className="text-sm text-muted-foreground">Loading tags…</p>
      ) : options.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Create tags in Settings → Customer statuses
        </p>
      ) : (
        <div className="max-h-48 space-y-1 overflow-y-auto">
          {options.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-muted"
            >
              <Checkbox
                checked={selected.has(option.value.toLowerCase())}
                disabled={disabled || busy}
                onCheckedChange={() => toggle(option.value)}
              />
              <span className="min-w-0 break-words">{option.label}</span>
            </label>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setDraft(tags);
            setOpen(false);
          }}
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={disabled || busy || loadingOptions || !dirty}
          onClick={() => void apply()}
        >
          Apply tags
        </Button>
      </div>
    </div>
  );

  if (compact) {
    return (
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setDraft(tags);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={cn(
              'flex w-full min-w-0 max-w-full flex-col items-stretch gap-0.5 text-left',
              className,
            )}
            aria-label="Edit tags"
            title={tags.length ? tags.join(', ') : undefined}
          >
            {tags.length > 0 ? (
              tags.slice(0, 2).map((tag, index) => (
                <Badge
                  key={`${tag}-${index}`}
                  variant="secondary"
                  className="flex w-full min-w-0 max-w-full whitespace-normal break-words rounded-md px-1.5 py-0.5 text-left text-[10px] font-medium leading-tight"
                  title={tag}
                >
                  {tag}
                </Badge>
              ))
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Tag className="size-3" />
                No tag
              </span>
            )}
            {tags.length > 2 ? (
              <span className="text-[10px] text-muted-foreground">+{tags.length - 2}</span>
            ) : null}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56 p-3">
          {checklist}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.length ? (
          tags.map((tag, index) => (
            <Badge
              key={`${tag}-${index}`}
              variant="secondary"
              className="flex max-w-[14rem] min-w-0 whitespace-normal break-words rounded-md font-normal leading-tight"
              title={tag}
            >
              {tag}
            </Badge>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">No tags yet</p>
        )}
        {!open ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => {
              setDraft(tags);
              setOpen(true);
            }}
          >
            Edit tags
          </Button>
        ) : null}
      </div>
      {open ? checklist : null}
    </div>
  );
}
