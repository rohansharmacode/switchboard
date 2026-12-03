import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import { Tip } from "@/components/ui/tooltip";
import { copy } from "@/lib/copy";

/*
  The console is one patch panel, not a pile of cards. Panels sit in a
  single hairline grid (PanelGrid) and share their rules, so the whole
  home screen reads as one instrument. Each panel header carries a jack:
  green when its data is live, amber when it comes from the replay.
*/

/** Hairline grid that joins panels edge to edge. One outer radius, square inner cells. */
export function PanelGrid({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("grid gap-px overflow-hidden rounded-card border border-rule-soft bg-rule-soft", className)}>{children}</div>
  );
}

type WidgetProps = {
  title: string;
  /** What the panel shows and where the data comes from. */
  tooltip: string;
  count?: number;
  href?: string;
  /** The data is from the stored replay campaign. */
  replay?: boolean;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** One panel in the PanelGrid: jack, title, count, badges, View all. */
export function Widget({ title, tooltip, count, href, replay, actions, className, children }: WidgetProps) {
  return (
    <section className={cn("flex min-w-0 flex-col bg-paper", className)} aria-label={title}>
      <header className="flex h-11 shrink-0 items-center gap-2.5 border-b border-rule-faint px-4">
        <Tip content={replay ? copy.shell.replayTooltip : copy.console.liveTooltip} focusable={false}>
          <span className="grid size-4 place-items-center">
            <StatusDot tone={replay ? "warn" : "good"} />
          </span>
        </Tip>
        <Tip content={tooltip} className="min-w-0">
          <h2 className="truncate text-small font-semibold whitespace-nowrap text-ink">{title}</h2>
        </Tip>
        {count !== undefined && <span className="num font-mono text-label text-ink-3">{count}</span>}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {actions}
          {href && (
            <Link
              href={href}
              className="group flex items-center gap-0.5 rounded-chip px-1.5 py-1 text-label font-medium whitespace-nowrap text-ink-2 transition-colors hover:bg-accent-soft hover:text-accent"
            >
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

/** Row hover: a 2px accent patch slides in on the left edge. */
export const PATCH_ROW =
  "relative transition-colors hover:bg-paper-3 before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:origin-center before:scale-y-0 before:rounded-full before:bg-accent before:transition-transform before:duration-150 hover:before:scale-y-100";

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

/** Column head row for compact panel tables. Sans, sentence case: words for people, mono for data. */
export function WidgetHead({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid h-8 items-center gap-3 border-b border-rule-faint px-4 text-label text-ink-3", className)}>
      {children}
    </div>
  );
}
