'use client';

import * as React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Link2,
  List,
  ListOrdered,
  Strikethrough,
  Underline,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type AlertMessageEditorProps = {
  initialHtml?: string;
  onChange: (html: string, textLength: number) => void;
};

function run(command: string, value?: string) {
  document.execCommand(command, false, value);
}

export function AlertMessageEditor({ initialHtml = '', onChange }: AlertMessageEditorProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const savedRange = React.useRef<Range | null>(null);
  const [length, setLength] = React.useState(0);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = initialHtml;
    const text = (el.textContent ?? '').replace(/\u00a0/g, ' ').trim();
    setLength(text.length);
    onChange(el.innerHTML, text.length);
    // Load the saved HTML once when this editor is mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function rememberSelection() {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (ref.current?.contains(range.commonAncestorContainer)) {
      savedRange.current = range;
    }
  }

  function restoreSelection() {
    const range = savedRange.current;
    const selection = window.getSelection();
    if (!range || !selection) return;
    selection.removeAllRanges();
    selection.addRange(range);
    ref.current?.focus();
  }

  function sync() {
    const el = ref.current;
    if (!el) return;
    const text = (el.textContent ?? '').replace(/\u00a0/g, ' ').trim();
    setLength(text.length);
    onChange(el.innerHTML, text.length);
  }

  function addLink() {
    const url = window.prompt('Link address');
    if (!url) return;
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    run('createLink', href);
    sync();
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border/80 bg-background">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border/70 bg-muted/30 p-1">
        <select
          aria-label="Style"
          defaultValue="p"
          className="h-7 rounded-md border border-transparent bg-transparent px-1 text-xs"
          onMouseDown={rememberSelection}
          onChange={(event) => {
            restoreSelection();
            run('formatBlock', event.target.value);
            sync();
          }}
        >
          <option value="p">Normal</option>
          <option value="h3">Heading</option>
        </select>
        <select
          aria-label="Size"
          defaultValue="3"
          className="h-7 rounded-md border border-transparent bg-transparent px-1 text-xs"
          onMouseDown={rememberSelection}
          onChange={(event) => {
            restoreSelection();
            run('fontSize', event.target.value);
            sync();
          }}
        >
          <option value="2">Small</option>
          <option value="3">Size</option>
          <option value="5">Large</option>
          <option value="6">Larger</option>
        </select>
        <ToolButton label="Bold" onClick={() => run('bold')}>
          <Bold className="size-3.5" />
        </ToolButton>
        <ToolButton label="Italic" onClick={() => run('italic')}>
          <Italic className="size-3.5" />
        </ToolButton>
        <ToolButton label="Underline" onClick={() => run('underline')}>
          <Underline className="size-3.5" />
        </ToolButton>
        <ToolButton label="Strikethrough" onClick={() => run('strikeThrough')}>
          <Strikethrough className="size-3.5" />
        </ToolButton>
        <span className="mx-1 h-4 w-px bg-border" />
        <ToolButton label="Bullet list" onClick={() => run('insertUnorderedList')}>
          <List className="size-3.5" />
        </ToolButton>
        <ToolButton label="Numbered list" onClick={() => run('insertOrderedList')}>
          <ListOrdered className="size-3.5" />
        </ToolButton>
        <span className="mx-1 h-4 w-px bg-border" />
        <ToolButton label="Align left" onClick={() => run('justifyLeft')}>
          <AlignLeft className="size-3.5" />
        </ToolButton>
        <ToolButton label="Align center" onClick={() => run('justifyCenter')}>
          <AlignCenter className="size-3.5" />
        </ToolButton>
        <ToolButton label="Align right" onClick={() => run('justifyRight')}>
          <AlignRight className="size-3.5" />
        </ToolButton>
        <span className="mx-1 h-4 w-px bg-border" />
        <ToolButton label="Link" onClick={addLink}>
          <Link2 className="size-3.5" />
        </ToolButton>
      </div>
      <div
        ref={ref}
        role="textbox"
        aria-multiline
        aria-label="Your message"
        contentEditable
        suppressContentEditableWarning
        data-placeholder="Your message"
        className={cn(
          'min-h-40 px-3 py-2 text-sm outline-none',
          '[&:empty]:before:text-muted-foreground [&:empty]:before:content-[attr(data-placeholder)]',
          '[&_h3]:text-base [&_h3]:font-semibold',
          '[&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5',
          '[&_a]:text-primary [&_a]:underline',
        )}
        onInput={sync}
      />
      <p className={cn('px-3 pb-2 text-right text-[11px] text-muted-foreground', length > 5000 && 'text-destructive')}>
        {length.toLocaleString()} / 5,000
      </p>
    </div>
  );
}

function ToolButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className="size-7"
      aria-label={label}
      title={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
