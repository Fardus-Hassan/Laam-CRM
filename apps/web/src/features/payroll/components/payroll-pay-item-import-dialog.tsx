'use client';

import * as React from 'react';
import type { PayItemImportResult } from '@laam/types';
import { AlertTriangle, CheckCircle2, Download, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { payrollApi } from '@/features/payroll/api/payroll-api';

const MAX_FILE_BYTES = 2 * 1024 * 1024;

/**
 * Upload monthly amounts from Excel: download the template, fill it, check it,
 * then apply. Nothing is saved unless every row is valid.
 */
export function PayrollPayItemImportDialog({
  open,
  onClose,
  yearMonth,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  yearMonth: string;
  onImported: (needsRegenerate: boolean) => void;
}) {
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<PayItemImportResult | null>(null);
  const [busy, setBusy] = React.useState<'template' | 'check' | 'apply' | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setFile(null);
    setPreview(null);
    setBusy(null);
  }, [open]);

  function pickFile(next: File | undefined) {
    setPreview(null);
    if (!next) return setFile(null);
    if (!/\.xlsx$/i.test(next.name)) {
      toast.error('Choose an .xlsx file (Excel workbook)');
      return;
    }
    if (next.size > MAX_FILE_BYTES) {
      toast.error('File must be 2 MB or smaller');
      return;
    }
    setFile(next);
  }

  async function downloadTemplate() {
    setBusy('template');
    try {
      await payrollApi.downloadPayItemTemplate(yearMonth);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Download failed');
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    if (!file) return;
    setBusy('check');
    try {
      setPreview(await payrollApi.importPayItems(yearMonth, file, true));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read the file');
    } finally {
      setBusy(null);
    }
  }

  async function apply() {
    if (!file) return;
    setBusy('apply');
    try {
      const res = await payrollApi.importPayItems(yearMonth, file, false);
      if (res.errors.length > 0 || res.dryRun) {
        setPreview(res);
        return;
      }
      toast.success(
        res.needsRegenerate
          ? `${res.changes} amount(s) imported. Regenerate the draft to put them on payslips.`
          : `${res.changes} amount(s) imported.`,
      );
      onImported(res.needsRegenerate);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setBusy(null);
    }
  }

  const ready = preview && preview.errors.length === 0 && preview.changes > 0;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload monthly amounts: {yearMonth}</DialogTitle>
          <DialogDescription>
            Fill the template in Excel and upload it. Nothing is saved until every row is
            correct, and you see a preview first.
          </DialogDescription>
        </DialogHeader>

        <ol className="space-y-4 text-sm">
          <li className="space-y-2">
            <p className="font-medium">1. Download the template</p>
            <p className="text-xs text-muted-foreground">
              It already has every salaried employee and this month&apos;s current amounts.
              Do not change the Employee ID column.
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => void downloadTemplate()}
            >
              <Download className="size-4" />
              {busy === 'template' ? 'Preparing…' : 'Download template'}
            </Button>
          </li>
          <li className="space-y-2">
            <p className="font-medium">2. Upload the filled file</p>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => inputRef.current?.click()}
              >
                <Upload className="size-4" />
                Choose file
              </Button>
              <span className="truncate text-xs text-muted-foreground">
                {file ? file.name : 'No file chosen'}
              </span>
            </div>
          </li>
        </ol>

        {preview ? (
          <div className="space-y-2 rounded-lg border border-border/60 p-3 text-sm">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>{preview.rows} row(s) read</span>
              <span className="font-medium">{preview.changes} change(s)</span>
              <span className="text-muted-foreground">{preview.unchanged} unchanged</span>
            </div>
            {preview.errors.length > 0 ? (
              <div className="space-y-1 rounded-md bg-destructive/10 p-2 text-destructive">
                <p className="flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="size-4" />
                  Fix {preview.errors.length} problem(s) in the file and upload again
                </p>
                <ul className="max-h-40 space-y-0.5 overflow-auto text-xs">
                  {preview.errors.slice(0, 50).map((err, i) => (
                    <li key={`${err.row}-${i}`}>
                      {err.row > 0 ? `Row ${err.row}: ` : ''}
                      {err.message}
                    </li>
                  ))}
                  {preview.errors.length > 50 ? (
                    <li>…and {preview.errors.length - 50} more</li>
                  ) : null}
                </ul>
              </div>
            ) : preview.changes === 0 ? (
              <p className="text-muted-foreground">
                The file matches what is already saved. Nothing to import.
              </p>
            ) : (
              <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-4" />
                File looks good. Apply to save these amounts.
              </p>
            )}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" disabled={busy !== null} onClick={onClose}>
            Cancel
          </Button>
          {ready ? (
            <Button disabled={busy !== null} onClick={() => void apply()}>
              {busy === 'apply' ? 'Saving…' : `Apply ${preview.changes} change(s)`}
            </Button>
          ) : (
            <Button disabled={!file || busy !== null} onClick={() => void check()}>
              {busy === 'check' ? 'Checking…' : 'Check file'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
