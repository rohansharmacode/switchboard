import type { ReactNode } from "react";

type EmptyStateProps = {
  title: string;
  body?: string;
  action?: ReactNode;
};

export function EmptyState({ title, body, action }: EmptyStateProps) {
  return (
    <div className="glass flex flex-col items-start gap-3 border border-dashed border-rule px-8 py-10">
      <p className="text-lead font-bold">{title}</p>
      {body && <p className="max-w-[60ch] text-body text-ink-2">{body}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
