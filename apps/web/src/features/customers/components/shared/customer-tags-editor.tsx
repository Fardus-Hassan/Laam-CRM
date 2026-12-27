'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';

import { FormSearchSelect } from '@/components/form/form-search-select';
import { Badge } from '@/components/ui/badge';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { ordersApi } from '@/features/orders/api/orders-api';
import { cn } from '@/lib/utils';

const MAX_TAGS = 20;

type TagOption = { value: string; label: string };

type CustomerTagsEditorProps = {
  tags: string[];
  disabled?: boolean;
  onSave: (tags: string[]) => Promise<void>;
  className?: string;
};

/** Assign org-defined tags from a dropdown (Settings → Customer statuses). */
export function CustomerTagsEditor({
  tags,
  disabled,
  onSave,
  className,
}: CustomerTagsEditorProps) {
  const [options, setOptions] = React.useState<TagOption[]>([]);
  const [loadingOptions, setLoadingOptions] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [pick, setPick] = React.useState('');
  const { confirm, confirmDialog } = useConfirmDialog();

  React.useEffect(() => {
    let cancelled = false;
    setLoadingOptions(true);
    void ordersApi
      .getFormOptions()
      .then((opts) => {
        if (cancelled) return;
        setOptions(
          (opts.customerTags ?? []).map((t) => ({
            value: t.label,
            label: t.label,
          })),
        );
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
  }, []);

  const atMax = tags.length >= MAX_TAGS;

  const commit = React.useCallback(
    async (next: string[]) => {
      setBusy(true);
      try {
        await onSave(next);
      } finally {
        setBusy(false);
      }
    },
    [onSave],
  );

  async function addFromSelect(label: string) {
    setPick('');
    const tag = label.trim();
    if (!tag) return;
    if (tags.length >= MAX_TAGS) {
      toast.error(`Max ${MAX_TAGS} tags`);
      return;
    }
    await commit([...tags, tag]);
  }

  async function removeTag(index: number) {
    const tag = tags[index];
    if (!tag) return;
    const ok = await confirm({
      title: 'Remove tag?',
      description: `Remove “${tag}” from this customer?`,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    await commit(tags.filter((_, i) => i !== index));
  }

  return (
    <div className={cn('space-y-2', className)}>
      {confirmDialog}
      {tags.length ? (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag, index) => (
            <Badge key={`${tag}-${index}`} variant="secondary" className="gap-1 pr-1 font-normal">
              {tag}
              <button
                type="button"
                className="rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                aria-label={`Remove ${tag}`}
                disabled={disabled || busy}
                onClick={() => void removeTag(index)}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No tags yet</p>
      )}

      <FormSearchSelect
        value={pick}
        onChange={(value) => {
          if (value) void addFromSelect(value);
          else setPick('');
        }}
        options={options}
        placeholder={
          loadingOptions
            ? 'Loading tags…'
            : options.length === 0
              ? 'Create tags in Settings → Customer statuses'
              : atMax
                ? `Max ${MAX_TAGS} tags`
                : 'Select tag…'
        }
        disabled={disabled || busy || loadingOptions || options.length === 0 || atMax}
      />
    </div>
  );
}
