import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";

type EmptyStateProps = {
  title: string;
  body?: string;
  action?: ReactNode;
  icon?: LucideIcon;
};

export function EmptyState({ title, body, action, icon: Icon = Inbox }: EmptyStateProps) {
  return (
    <div className="relative overflow-hidden rounded-card border border-dashed border-rule bg-paper">
      <div aria-hidden className="bg-dot-grid mask-fade-b absolute inset-0 opacity-60" />
      <div className="relative flex flex-col items-start gap-3 px-8 py-10">
        <span aria-hidden className="icon-box size-10 text-ink-3">
          <Icon className="size-5" />
        </span>
        <p className="text-lead font-semibold">{title}</p>
        {body && <p className="max-w-[60ch] text-body text-ink-2">{body}</p>}
        {action && <div className="pt-2">{action}</div>}
      </div>
    </div>
  );
}
