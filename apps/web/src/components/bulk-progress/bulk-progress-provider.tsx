'use client';

import * as React from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';

/** A request failed before this item could be tried. Stop the rest. */
export class BulkStopError extends Error {
  readonly abort = true;
}

type CountedResult = {
  successCount: number;
  failedCount: number;
  message?: string;
};

type RunState = {
  open: boolean;
  title: string;
  total: number;
  done: number;
  failed: number;
  phase: 'running' | 'done';
  note: string | null;
  errors: string[];
};

const CLOSED: RunState = {
  open: false,
  title: '',
  total: 0,
  done: 0,
  failed: 0,
  phase: 'done',
  note: null,
  errors: [],
};

type RunArgs<T> = {
  title: string;
  items: T[];
  work: (item: T) => Promise<void>;
};

export type BulkProgressResult = {
  successCount: number;
  failedCount: number;
  summary: string;
  /** True when the progress dialog showed the result. Callers should not toast again. */
  shown: boolean;
};

type BulkProgressContextValue = {
  run: <T>(args: RunArgs<T>) => Promise<BulkProgressResult>;
};

const BulkProgressContext = React.createContext<BulkProgressContextValue | null>(null);

function summaryOf(done: number, failed: number, total: number, note: string | null) {
  const left = Math.max(0, total - done - failed);
  if (note) return note;
  if (failed === 0) return `${done} of ${total} done`;
  return `${done} done, ${failed} failed, ${left} left`;
}

/** Turn one bulk API result into a per-item success, a counted failure, or a full stop. */
export async function assertBulkItem(request: Promise<CountedResult>) {
  let result: CountedResult;
  try {
    result = await request;
  } catch (error) {
    throw new BulkStopError(error instanceof Error ? error.message : 'Stopped');
  }
  if (result.failedCount > 0 || result.successCount < 1) {
    throw new Error(result.message || 'This one failed');
  }
}

export function useBulkProgress() {
  const value = React.useContext(BulkProgressContext);
  if (!value) {
    throw new Error('useBulkProgress must be used inside BulkProgressProvider');
  }
  return value;
}

export function BulkProgressProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<RunState>(CLOSED);
  const running = React.useRef(false);
  const closeTimer = React.useRef(0);

  const close = React.useCallback(() => {
    if (running.current) return;
    window.clearTimeout(closeTimer.current);
    setState(CLOSED);
  }, []);

  React.useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const run = React.useCallback(async <T,>(args: RunArgs<T>): Promise<BulkProgressResult> => {
    const items = args.items;
    if (items.length <= 1) {
      const only = items[0];
      if (only !== undefined) await args.work(only);
      return {
        successCount: items.length,
        failedCount: 0,
        summary: '',
        shown: false,
      };
    }
    if (running.current) {
      throw new BulkStopError('Wait for the current bulk action to finish');
    }

    window.clearTimeout(closeTimer.current);
    running.current = true;
    let done = 0;
    let failed = 0;
    let note: string | null = null;
    const errors: string[] = [];
    setState({
      open: true,
      title: args.title,
      total: items.length,
      done: 0,
      failed: 0,
      phase: 'running',
      note: null,
      errors: [],
    });

    try {
      for (const item of items) {
        try {
          await args.work(item);
          done += 1;
        } catch (error) {
          if (error instanceof BulkStopError) {
            note = error.message;
            break;
          }
          failed += 1;
          const message = error instanceof Error ? error.message : 'Failed';
          if (errors.length < 3 && !errors.includes(message)) errors.push(message);
        }
        setState((current) => ({
          ...current,
          done,
          failed,
          note,
          errors: [...errors],
        }));
      }
    } finally {
      running.current = false;
      const allDone = failed === 0 && note == null && done === items.length;
      setState((current) => ({
        ...current,
        open: true,
        done,
        failed,
        phase: 'done',
        note,
        errors: [...errors],
      }));
      if (allDone) {
        closeTimer.current = window.setTimeout(() => setState(CLOSED), 700);
      }
    }

    return {
      successCount: done,
      failedCount: failed,
      summary: summaryOf(done, failed, items.length, note),
      shown: true,
    };
  }, []);

  const processed = state.done + state.failed;
  const left = Math.max(0, state.total - processed);
  const percent = state.total === 0 ? 0 : Math.round((processed / state.total) * 100);

  const value = React.useMemo(() => ({ run }), [run]);

  return (
    <BulkProgressContext.Provider value={value}>
      {children}
      <Dialog open={state.open} onOpenChange={(open) => { if (!open) close(); }}>
        <DialogContent
          showCloseButton={state.phase === 'done'}
          className="z-[80] sm:max-w-md"
          onEscapeKeyDown={(event) => {
            if (state.phase === 'running') event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (state.phase === 'running') event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>{state.title}</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {state.phase === 'running' ? 'Working through the selection' : 'Finished'}
            </p>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <p className="text-3xl font-semibold tracking-tight tabular-nums">
                {processed}
                <span className="text-lg font-medium text-muted-foreground"> / {state.total}</span>
              </p>
              <p className="pb-1 text-sm font-medium tabular-nums text-muted-foreground">{percent}%</p>
            </div>
            <Progress
              value={percent}
              className="h-2.5"
              aria-label={`${processed} of ${state.total}`}
            />
            <div className="grid grid-cols-3 gap-2 text-center">
              <Count label="Done" value={state.done} />
              <Count label="Left" value={left} />
              <Count label="Failed" value={state.failed} tone={state.failed > 0 ? 'bad' : 'ok'} />
            </div>
            {state.note ? <p className="text-sm text-destructive">{state.note}</p> : null}
            {state.errors.length > 0 ? (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {state.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            ) : null}
          </div>
          {state.phase === 'done' ? (
            <DialogFooter>
              <Button type="button" onClick={close}>
                Close
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>
    </BulkProgressContext.Provider>
  );
}

function Count({
  label,
  value,
  tone = 'ok',
}: {
  label: string;
  value: number;
  tone?: 'ok' | 'bad';
}) {
  return (
    <div className="rounded-lg border border-border/70 bg-muted/30 px-2 py-2">
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p
        className={
          tone === 'bad' && value > 0
            ? 'text-lg font-semibold tabular-nums text-destructive'
            : 'text-lg font-semibold tabular-nums'
        }
      >
        {value}
      </p>
    </div>
  );
}
