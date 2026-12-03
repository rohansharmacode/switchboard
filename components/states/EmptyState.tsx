import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";

type EmptyStateProps = {
  title: string;
  body?: string;
  /** One action, usually a single primary Button. */
  action?: ReactNode;
  icon?: LucideIcon;
};

/** Dashed area on the one radius: 20px line icon, one-line headline, one-line help, one action. */
export function EmptyState({ title, body, action, icon: Icon = Inbox }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-box border border-dashed border-line-strong px-6 py-10 text-center">
      <Icon aria-hidden className="size-5 text-ink-3" strokeWidth={1.75} />
      <p className="mt-1 text-body font-semibold text-ink">{title}</p>
      {body && <p className="max-w-[52ch] text-small text-ink-2">{body}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
