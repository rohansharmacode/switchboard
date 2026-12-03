import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";

type EmptyStateProps = {
  title: string;
  body?: string;
  /** One action, usually a single Button. */
  action?: ReactNode;
  icon?: LucideIcon;
};

/** Empty panel: icon, what is missing, how to fill it, one action. */
export function EmptyState({ title, body, action, icon: Icon = Inbox }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-rule bg-paper px-6 py-12 text-center">
      <span aria-hidden className="grid size-11 place-items-center rounded-full border border-rule-soft bg-paper-2 text-ink-2">
        <Icon className="size-5" />
      </span>
      <div className="flex flex-col items-center gap-1">
        <p className="text-body font-semibold text-ink">{title}</p>
        {body && <p className="max-w-[52ch] text-small text-ink-2">{body}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
