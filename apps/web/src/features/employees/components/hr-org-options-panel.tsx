'use client';

import * as React from 'react';
import type { HrOrgOption, HrOrgOptionKind } from '@laam/types';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { cn } from '@/lib/utils';

export function HrOrgOptionsDialog({
  open,
  onOpenChange,
  initialKind = 'department',
  departments,
  designations,
  onChanged,
  onRenamed,
  onHidden,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialKind?: HrOrgOptionKind;
  departments: HrOrgOption[];
  designations: HrOrgOption[];
  onChanged: () => Promise<void> | void;
  onRenamed?: (kind: HrOrgOptionKind, from: string, to: string) => void;
  onHidden?: (kind: HrOrgOptionKind, label: string) => void;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [kind, setKind] = React.useState<HrOrgOptionKind>(initialKind);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState('');
  const [newLabel, setNewLabel] = React.useState('');
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const items = kind === 'department' ? departments : designations;
  const noun = kind === 'department' ? 'department' : 'designation';

  React.useEffect(() => {
    if (!open) return;
    setKind(initialKind);
    setEditingId(null);
    setDraft('');
    setNewLabel('');
  }, [open, initialKind]);

  function startEdit(item: HrOrgOption) {
    setEditingId(item.id);
    setDraft(item.label);
  }

  async function saveLabel(item: HrOrgOption) {
    const label = draft.trim();
    setEditingId(null);
    if (!label || label === item.label) {
      setDraft('');
      return;
    }
    setBusyId(item.id);
    try {
      await attendanceApi.updateHrOption(item.id, { label });
      onRenamed?.(kind, item.label, label);
      toast.success(
        kind === 'department' ? 'Department renamed' : 'Designation renamed',
      );
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Rename failed');
    } finally {
      setBusyId(null);
      setDraft('');
    }
  }

  async function hideItem(item: HrOrgOption) {
    const ok = await confirm({
      title: `Remove “${item.label}”?`,
      description:
        'It leaves the dropdown. People already tagged keep this name until you change their profile.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    setBusyId(item.id);
    try {
      await attendanceApi.deleteHrOption(item.id);
      onHidden?.(kind, item.label);
      toast.success(
        kind === 'department' ? 'Department removed' : 'Designation removed',
      );
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Remove failed');
    } finally {
      setBusyId(null);
    }
  }

  async function addItem() {
    const label = newLabel.trim();
    if (!label) {
      toast.error('Enter a name');
      return;
    }
    setBusyId('new');
    try {
      await attendanceApi.createHrOption({ kind, label });
      setNewLabel('');
      toast.success(
        kind === 'department' ? 'Department added' : 'Designation added',
      );
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not add');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Departments & designations</DialogTitle>
          <DialogDescription>
            Used on employee profiles and filters. Rename or remove without leaving
            this page.
          </DialogDescription>
        </DialogHeader>
        <div className="inline-flex w-full gap-1 rounded-lg border bg-muted/40 p-1">
          <Button
            type="button"
            size="sm"
            variant={kind === 'department' ? 'default' : 'ghost'}
            className={cn(
              'h-8 flex-1 text-xs',
              kind !== 'department' && 'text-muted-foreground',
            )}
            onClick={() => {
              setKind('department');
              setEditingId(null);
            }}
          >
            Departments
            <span className="tabular-nums opacity-70">{departments.length}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={kind === 'designation' ? 'default' : 'ghost'}
            className={cn(
              'h-8 flex-1 text-xs',
              kind !== 'designation' && 'text-muted-foreground',
            )}
            onClick={() => {
              setKind('designation');
              setEditingId(null);
            }}
          >
            Designations
            <span className="tabular-nums opacity-70">{designations.length}</span>
          </Button>
        </div>
        <div className="max-h-72 overflow-auto rounded-md border">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              No {noun}s yet.
            </p>
          ) : (
            <ul className="divide-y">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2 px-2 py-1.5"
                >
                  {editingId === item.id ? (
                    <Input
                      autoFocus
                      className="h-8 min-w-0 flex-1"
                      value={draft}
                      disabled={busyId === item.id}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={() => void saveLabel(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          (e.target as HTMLInputElement).blur();
                        }
                        if (e.key === 'Escape') {
                          setEditingId(null);
                          setDraft('');
                        }
                      }}
                    />
                  ) : (
                    <p className="min-w-0 flex-1 truncate px-1 text-sm">
                      {item.label}
                    </p>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0"
                    disabled={busyId === item.id}
                    aria-label={`Rename ${item.label}`}
                    onClick={() => startEdit(item)}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                    disabled={busyId === item.id}
                    aria-label={`Remove ${item.label}`}
                    onClick={() => void hideItem(item)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex gap-2">
          <Input
            className="h-8 min-w-0 flex-1"
            value={newLabel}
            disabled={busyId === 'new'}
            placeholder={
              kind === 'department' ? 'New department' : 'New designation'
            }
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void addItem();
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            className="h-8 shrink-0"
            disabled={busyId === 'new'}
            onClick={() => void addItem()}
          >
            <Plus className="size-3.5" />
            Add
          </Button>
        </div>
        {confirmDialog}
      </DialogContent>
    </Dialog>
  );
}
