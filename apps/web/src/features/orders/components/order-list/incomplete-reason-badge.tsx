import type { IncompleteReason } from '@laam/types';
import { incompleteReasonLabel, incompleteReasonSchema } from '@laam/types';
import {
  Ban,
  Bot,
  CircleHelp,
  CircleX,
  CreditCard,
  DoorOpen,
  Eye,
  Globe,
  MousePointerClick,
  Repeat,
  RotateCcw,
  ShieldBan,
  ShoppingCart,
  UserCog,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '@/lib/utils';

const REASON_STYLE: Record<IncompleteReason, { short: string; icon: LucideIcon; className: string }> = {
  page_visit: {
    short: 'Page visit',
    icon: Eye,
    className: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  },
  checkout_in_progress: {
    short: 'Checkout',
    icon: ShoppingCart,
    className: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  blocked_origin: {
    short: 'Origin',
    icon: Globe,
    className: 'border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300',
  },
  blocked_noad: {
    short: 'No ad',
    icon: MousePointerClick,
    className: 'border-orange-500/40 bg-orange-500/10 text-orange-800 dark:text-orange-200',
  },
  blocked_bot: {
    short: 'Bot',
    icon: Bot,
    className: 'border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-300',
  },
  abandoned: {
    short: 'Abandoned',
    icon: DoorOpen,
    className: 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300',
  },
  repeat_order: {
    short: 'Repeat order',
    icon: Repeat,
    className: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  blocked_ip: {
    short: 'IP blocked',
    icon: ShieldBan,
    className: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
  },
  blocked: {
    short: 'CRM blocked',
    icon: Ban,
    className: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
  },
  cancelled: {
    short: 'Cancelled',
    icon: CircleX,
    className: 'border-zinc-500/40 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300',
  },
  customer_again_submitted: {
    short: 'Again submitted',
    icon: RotateCcw,
    className: 'border-teal-500/40 bg-teal-500/10 text-teal-800 dark:text-teal-300',
  },
  pending_payment: {
    short: 'Payment pending',
    icon: CreditCard,
    className: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  manual: {
    short: 'Moved by team',
    icon: UserCog,
    className: 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  other: {
    short: 'Other',
    icon: CircleHelp,
    className: 'border-border bg-muted text-muted-foreground',
  },
};

type IncompleteReasonBadgeProps = {
  reason: string;
  externalStatus?: string | null;
  className?: string;
};

export function IncompleteReasonBadge({ reason, externalStatus, className }: IncompleteReasonBadgeProps) {
  const parsed = incompleteReasonSchema.safeParse(reason);
  const style = REASON_STYLE[parsed.success ? parsed.data : 'other'];
  const Icon = style.icon;
  const full = incompleteReasonLabel(reason);

  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-4',
        style.className,
        className,
      )}
      title={externalStatus ? `${full} · Website status: ${externalStatus}` : full}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{style.short}</span>
    </span>
  );
}
