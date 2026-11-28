'use client';

import * as React from 'react';
import type { GlobalAlertTemplate } from '@laam/types';
import { Pencil, Play, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { alertsApi } from '@/features/alerts/api/alerts-api';
import { AlertTimerPicker } from '@/features/alerts/components/alert-clock';

type SavedAlertListProps = {
  templates: GlobalAlertTemplate[];
  onChanged: () => void;
  onLoad: (template: GlobalAlertTemplate) => void;
};

export function SavedAlertList({ templates, onChanged, onLoad }: SavedAlertListProps) {
  if (!templates.length) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Saved messages</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2">
        {templates.map((template) => (
          <SavedAlertRow key={template.id} template={template} onChanged={onChanged} onLoad={onLoad} />
        ))}
      </CardContent>
    </Card>
  );
}

function SavedAlertRow({
  template,
  onChanged,
  onLoad,
}: {
  template: GlobalAlertTemplate;
  onChanged: () => void;
  onLoad: (template: GlobalAlertTemplate) => void;
}) {
  const [minutes, setMinutes] = React.useState(15);
  const [running, setRunning] = React.useState(false);

  async function run() {
    if (minutes < 0 || minutes > 1440) {
      toast.error('Set the timer up to 24 hours');
      return;
    }
    setRunning(true);
    try {
      await alertsApi.runTemplate(template.id, minutes);
      onChanged();
      toast.success(minutes > 0 ? `Showing for ${minutes} minutes` : 'Showing now');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not run this message');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 sm:flex-row">
      <AlertTimerPicker minutes={minutes} onChange={setMinutes} compact />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-sm font-medium">{template.name}</p>
        <p className="truncate text-xs text-muted-foreground">{template.title}</p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {template.kind === 'notice' ? 'Notice' : 'Alert'} · {template.audienceLabel}
        </p>
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
          <Button type="button" size="sm" disabled={running} onClick={() => void run()}>
            <Play className="size-3.5" />
            {running ? 'Running…' : 'Run'}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onLoad(template)}>
            <Pencil className="size-3.5" />
            Edit
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8"
            aria-label="Delete saved message"
            onClick={() => {
              void alertsApi
                .deleteTemplate(template.id)
                .then(() => {
                  onChanged();
                  toast.success('Saved message removed');
                })
                .catch((error: unknown) => {
                  toast.error(error instanceof Error ? error.message : 'Could not remove it');
                });
            }}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
