import { Label } from '@/components/ui/label';
import { InfoHint } from '@/components/ui/info-hint';
import { cn } from '@/lib/utils';

type FormFieldProps = {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  /** Shown as an (i) icon beside the label. */
  hint?: string;
  className?: string;
  labelAction?: React.ReactNode;
  children: React.ReactNode;
};

export function FormField({
  label,
  htmlFor,
  required,
  error,
  hint,
  className,
  labelAction,
  children,
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex min-h-5 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-0.5">
          <Label htmlFor={htmlFor} className="shrink-0 text-sm font-medium leading-none">
            {label}
            {required ? <span className="ml-0.5 text-destructive">*</span> : null}
          </Label>
          {hint ? <InfoHint content={hint} label={`${label} help`} /> : null}
        </div>
        {labelAction ? <div className="shrink-0">{labelAction}</div> : null}
      </div>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
