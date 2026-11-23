'use client';

import * as React from 'react';
import { ExternalLink, FileText, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;
const PDF_EXT_RE = /\.pdf$/i;

export type AttachmentItem = {
  name: string;
  url: string;
};

export function isImageAttachment(name: string, url: string) {
  return IMAGE_EXT_RE.test(name) || IMAGE_EXT_RE.test(url.split('?')[0] ?? '');
}

export function isPdfAttachment(name: string, url: string) {
  return PDF_EXT_RE.test(name) || PDF_EXT_RE.test(url.split('?')[0] ?? '');
}

export function AttachmentPreviewCard({
  name,
  url,
  pending,
  onRemove,
  className,
}: {
  name: string;
  url: string;
  pending?: boolean;
  onRemove?: () => void;
  className?: string;
}) {
  const [lightbox, setLightbox] = React.useState(false);
  const isImage = isImageAttachment(name, url);
  const isPdf = isPdfAttachment(name, url);

  return (
    <>
      <div
        className={cn(
          'group relative w-[7.5rem] overflow-hidden rounded-lg border bg-muted/40',
          pending && 'opacity-70',
          className,
        )}
      >
        {isImage ? (
          <button
            type="button"
            className="block w-full text-left"
            disabled={pending}
            onClick={() => setLightbox(true)}
            aria-label={`Preview ${name}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- blob/upload URLs */}
            <img
              src={url}
              alt={name}
              className="aspect-square w-full object-cover"
            />
          </button>
        ) : (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 px-2 text-muted-foreground hover:bg-muted/60"
            aria-label={`Open ${name}`}
            tabIndex={pending ? -1 : 0}
            onClick={(e) => {
              if (pending) e.preventDefault();
            }}
          >
            <FileText className="size-8" />
            <span className="line-clamp-2 text-center text-[10px] leading-tight">
              {isPdf ? 'PDF' : name}
            </span>
            <ExternalLink className="size-3 opacity-70" />
          </a>
        )}
        <div
          className="truncate border-t bg-background/90 px-1.5 py-1 text-[10px]"
          title={name}
        >
          {pending ? 'Uploading…' : name}
        </div>
        {onRemove && !pending ? (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="absolute right-1 top-1 z-10 size-6 opacity-90 shadow-sm"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onRemove();
            }}
            aria-label={`Remove ${name}`}
          >
            <X className="size-3.5" />
          </Button>
        ) : null}
      </div>

      {isImage ? (
        <Dialog open={lightbox} onOpenChange={setLightbox}>
          <DialogContent className="max-w-3xl gap-3">
            <DialogHeader>
              <DialogTitle className="truncate text-sm">{name}</DialogTitle>
            </DialogHeader>
            {/* eslint-disable-next-line @next/next/no-img-element -- blob/upload URLs */}
            <img
              src={url}
              alt={name}
              className="max-h-[70vh] w-full rounded-md object-contain bg-muted/30"
            />
            <div className="flex justify-end">
              <Button asChild type="button" size="sm" variant="outline">
                <a href={url} target="_blank" rel="noreferrer">
                  Open original
                </a>
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

export function AttachmentPreviewList({
  items,
  onRemove,
  empty,
  className,
  pending,
}: {
  items: AttachmentItem[];
  onRemove?: (item: AttachmentItem) => void;
  empty?: React.ReactNode;
  className?: string;
  pending?: AttachmentItem | null;
}) {
  if (!items.length && !pending) {
    return empty ? <>{empty}</> : null;
  }

  return (
    <div className={cn('flex flex-wrap gap-3', className)}>
      {pending ? (
        <AttachmentPreviewCard
          name={pending.name}
          url={pending.url}
          pending
        />
      ) : null}
      {items.map((file) => (
        <AttachmentPreviewCard
          key={`${file.name}-${file.url}`}
          name={file.name}
          url={file.url}
          onRemove={onRemove ? () => onRemove(file) : undefined}
        />
      ))}
    </div>
  );
}
