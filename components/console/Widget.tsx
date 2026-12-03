import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { Tip } from "@/components/ui/tooltip";
import { ReplayBadge } from "@/components/shell/ReplayBadge";
import { copy } from "@/lib/copy";

type WidgetProps = {
  title: string;
  /** What the widget shows and where the data comes from. */
  tooltip: string;
  count?: number;
  href?: string;
  /** The data is from the stored replay campaign. */
  replay?: boolean;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** Console panel: hairline header with title, count, badges and a View all link. */
export function Widget({ title, tooltip, count, href, replay, actions, className, children }: WidgetProps) {
  return (
    <section className={cn("glass flex min-w-0 flex-col overflow-hidden", className)} aria-label={title}>
      <header className="flex h-11 shrink-0 items-center gap-2.5 border-b border-rule-soft px-4">
        <Tip content={tooltip} className="min-w-0">
          <h2 className="truncate text-small font-semibold whitespace-nowrap text-ink">{title}</h2>
        </Tip>
        {count !== undefined && (
          <span className="num rounded-chip border border-rule-soft bg-paper-3 px-1.5 font-mono text-micro leading-5 text-ink-2">
            {count}
          </span>
        )}
        {replay && <ReplayBadge className="px-2 py-0.5" />}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {actions}
          {href && (
            <Link href={href} className="group flex items-center gap-0.5 text-label font-medium whitespace-nowrap text-accent hover:underline">
              {copy.console.viewAll}
              <ChevronRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

export function WidgetRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-10 items-center gap-3 border-b border-rule-faint px-4 last:border-b-0">
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-3.5 w-12" />
        </div>
      ))}
    </div>
  );
}

export function WidgetEmpty({ text }: { text: string }) {
  return <p className="flex flex-1 items-center px-4 py-6 text-small text-ink-3">{text}</p>;
}

/** Column head row for compact widget tables. */
export function WidgetHead({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid h-8 items-center gap-3 border-b border-rule-faint bg-paper-3 px-4", className)}>{children}</div>;
}
