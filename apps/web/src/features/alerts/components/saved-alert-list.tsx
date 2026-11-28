'use client';

import * as React from 'react';
import type { GlobalAlertTemplate } from '@laam/types';
import { toast } from 'sonner';

import { FormInput } from '@/components/form/form-input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { alertsApi } from '@/features/alerts/api/alerts-api';

type SavedAlertListProps = {
  templates: GlobalAlertTemplate[];
  onChanged: () => void;
  onLoad: (template: GlobalAlertTemplate) => void;
};

export function SavedAlertList({ templates, onChanged, onLoad }: SavedAlertListProps) {
  if (!templates.length) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Saved messages</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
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
  const [minutes, setMinutes] = React.useState('15');
  const [running, setRunning] = React.useState(false);

  async function run() {
    const trimmed = minutes.trim();
    const duration = trimmed ? Math.trunc(Number(trimmed)) : 0;
    if (trimmed && (!Number.isFinite(duration) || duration < 1 || duration > 1440)) {
      toast.error('Set the timer between 1 and 1440 minutes');
      return;
    }
    setRunning(true);
    try {
      await alertsApi.runTemplate(template.id, duration);
      onChanged();
      toast.success(duration > 0 ? `Showing for ${duration} minutes` : 'Showing now');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not run this message');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3 last:border-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{template.name}</p>
        <p className="text-xs text-muted-foreground">
          {template.kind === 'notice' ? 'Notice' : 'Alert'} · {template.audienceLabel}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FormInput
          type="number"
          min={1}
          max={1440}
          value={minutes}
          aria-label="Minutes"
          className="h-8 w-20"
          onChange={(event) => setMinutes(event.target.value)}
        />
        <span className="text-xs text-muted-foreground">min</span>
        <Button type="button" size="sm" disabled={running} onClick={() => void run()}>
          {running ? 'Running…' : 'Run'}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => onLoad(template)}>
          Edit
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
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
          Delete
        </Button>
      </div>
    </div>
  );
}
