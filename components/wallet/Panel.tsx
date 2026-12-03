import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Full-bleed hairline panel for tables. Header matches ChartPanel from components/charts. */
export function Panel({
  id,
  title,
  hint,
  aside,
  children,
  className,
}: {
  id: string;
  title: string;
  hint?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col overflow-hidden rounded-[var(--radius,8px)] border border-rule-soft bg-paper", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-rule-soft px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={id} className="font-mono text-micro font-medium tracking-wide text-ink-2 uppercase">
            {title}
          </h2>
          {hint && <p className="text-label text-ink-3">{hint}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}
