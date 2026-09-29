'use client';

import { Copy, ExternalLink } from 'lucide-react';
import { useMemo } from 'react';
import { toast } from 'sonner';

import { CollapsibleSection } from '@/components/form/collapsible-section';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { ORDER_SECTION_GRID_GAP } from '@/features/orders/components/create-order/section-layout';
import type { CreateOrderFormApi } from '@/features/orders/hooks/use-create-order-form';
import { cn } from '@/lib/utils';

type CreateOrderOtherSectionProps = {
  form: CreateOrderFormApi;
  /** Website landing URL — when present, its query params replace the manual UTM inputs. */
  landingUrl?: string;
  referrerUrl?: string;
};

function safeHttpUrl(value?: string): string | undefined {
  const text = value?.trim();
  return text && /^https?:\/\//i.test(text) ? text : undefined;
}

function urlParams(url: string): Array<[string, string]> {
  try {
    return [...new URL(url).searchParams.entries()];
  } catch {
    return [];
  }
}

function copy(text: string, label: string) {
  void navigator.clipboard.writeText(text);
  toast.success(`${label} copied`);
}

export function CreateOrderOtherSection({
  form,
  landingUrl,
  referrerUrl,
}: CreateOrderOtherSectionProps) {
  const { state, patch } = form;
  const url = safeHttpUrl(landingUrl);
  const referrer = safeHttpUrl(referrerUrl);
  const params = useMemo(() => (url ? urlParams(url) : []), [url]);

  if (url) {
    return (
      <CollapsibleSection title="Other Information" defaultOpen>
        <p className="mb-3 text-sm text-muted-foreground">
          Captured from the website link the customer ordered from.
        </p>

        <div className="space-y-3">
          <FormField label="Landing URL">
            <div className="flex items-center gap-2 rounded-md border border-border/70 bg-muted/20 px-3 py-2">
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 flex-1 truncate text-sm text-primary hover:underline"
                title={url}
              >
                {url}
              </a>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Open link"
              >
                <ExternalLink className="size-3.5" />
              </a>
              <button
                type="button"
                className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Copy link"
                onClick={() => copy(url, 'Landing URL')}
              >
                <Copy className="size-3.5" />
              </button>
            </div>
          </FormField>

          {referrer ? (
            <p className="truncate text-xs text-muted-foreground" title={referrer}>
              Came from · {referrer}
            </p>
          ) : null}

          {params.length ? (
            <div className={cn('grid sm:grid-cols-2 lg:grid-cols-4', ORDER_SECTION_GRID_GAP)}>
              {params.map(([key, value], index) => (
                <FormField key={`${key}-${index}`} label={key}>
                  <div className="flex items-center gap-1">
                    <FormInput value={value} readOnly title={value} className="bg-muted/20" />
                    <button
                      type="button"
                      className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title={`Copy ${key}`}
                      onClick={() => copy(value, key)}
                    >
                      <Copy className="size-3.5" />
                    </button>
                  </div>
                </FormField>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No parameters in this link.</p>
          )}
        </div>
      </CollapsibleSection>
    );
  }

  return (
    <CollapsibleSection title="Other Information" defaultOpen>
      <p className="mb-3 text-sm text-muted-foreground">
        Manually track ad information for this order (optional). Stored as URL parameters,
        just like website orders.
      </p>
      <div className={cn('grid sm:grid-cols-2 lg:grid-cols-4', ORDER_SECTION_GRID_GAP)}>
        <FormField label="UTM Source" htmlFor="utmSource">
          <FormInput
            id="utmSource"
            value={state.utmSource}
            onChange={(event) => patch({ utmSource: event.target.value })}
            placeholder="e.g. fb"
          />
        </FormField>
        <FormField label="UTM ID" htmlFor="utmId">
          <FormInput
            id="utmId"
            value={state.utmId}
            onChange={(event) => patch({ utmId: event.target.value })}
          />
        </FormField>
        <FormField label="UTM Content" htmlFor="utmContent">
          <FormInput
            id="utmContent"
            value={state.utmContent}
            onChange={(event) => patch({ utmContent: event.target.value })}
          />
        </FormField>
        <FormField label="UTM Campaign" htmlFor="utmCampaign">
          <FormInput
            id="utmCampaign"
            value={state.utmCampaign}
            onChange={(event) => patch({ utmCampaign: event.target.value })}
          />
        </FormField>
      </div>
    </CollapsibleSection>
  );
}
