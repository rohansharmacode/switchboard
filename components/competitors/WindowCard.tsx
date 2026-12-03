"use client";

import Link from "next/link";
import { Send } from "lucide-react";
import { copy } from "@/lib/copy";
import { cn } from "@/components/ui/cn";
import { useTickUp } from "@/components/ui/use-tick-up";
import { formatDate } from "@/components/competitors/format";
import { labelClass, panelClass } from "@/components/competitors/DifferencesCard";
import type { SwitchWindow, WindowStatus } from "@/components/competitors/window";

const text = copy.competitorTabs.window;

const BADGE: Record<WindowStatus, string> = {
  act_now: "border-accent bg-accent-soft text-accent",
  open: "border-line-strong bg-panel-2 text-ink",
  closing: "border-warn bg-warn-soft text-warn",
};

/** Window status: a dot and label. The dot pulses only while the window says act now. */
export function WindowBadge({ status, size = "md" }: { status: WindowStatus; size?: "sm" | "md" }) {
  const live = status === "act_now";
  return (
    <span
      title={text.statusHint[status]}
      className={cn(
        "inline-flex items-center gap-2 rounded-[var(--radius)] border font-medium whitespace-nowrap",
        size === "md" ? "px-3 py-1.5 text-small" : "px-2 py-0.5 text-label",
        BADGE[status],
      )}
    >
      <span aria-hidden className="relative inline-flex size-1.5">
        {live && (
          <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-50 [animation-duration:1.8s] motion-reduce:hidden" />
        )}
        <span className={cn("relative size-1.5 rounded-full", live ? "bg-accent" : status === "closing" ? "bg-warn" : "bg-ink-3")} />
      </span>
      {text.status[status]}
    </span>
  );
}

function Stop({ label, date, strong }: { label: string; date: string; strong?: boolean }) {
  return (
    <li className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 first:border-t-0">
      <span className="text-small text-ink-2">{label}</span>
      <span className={cn("font-serif text-small", strong ? "font-semibold text-ink" : "text-ink-2")}>{date}</span>
    </li>
  );
}

export function WindowCard({ window: w, outreachHref, className }: { window: SwitchWindow | null; outreachHref: string; className?: string }) {
  const abs = w ? Math.abs(w.days) : 0;
  const shown = useTickUp(abs, 0);
  return (
    <section aria-label={text.title} className={cn(panelClass, "flex flex-col", className)}>
      <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
        <h2 className="text-lead font-semibold tracking-tight text-ink">{text.title}</h2>
      </header>
      {w ? (
        <div className="flex flex-1 flex-col gap-5 px-5 py-5">
          <WindowBadge status={w.status} />
          <div className="flex flex-col gap-1">
            <span className={labelClass}>{w.effective ? text.effective : text.changed}</span>
            <span className="font-serif text-title leading-tight text-ink">{formatDate(w.date)}</span>
          </div>
          <div className="flex items-baseline gap-3">
            {w.days === 0 ? (
              <span className="text-lead font-semibold text-accent">{text.today}</span>
            ) : (
              <>
                <span className={cn("num font-mono text-stat leading-none font-semibold tabular-nums", w.days > 0 ? "text-accent" : "text-ink")}>
                  {shown}
                </span>
                <span className="text-body text-ink-2">{w.days > 0 ? text.ahead(abs) : text.since(abs)}</span>
              </>
            )}
          </div>
          <ol className="flex flex-col">
            <Stop label={text.oldCaptured} date={formatDate(w.trigger.before_acquired_at)} />
            <Stop label={text.newCaptured} date={formatDate(w.trigger.after_acquired_at)} />
            {w.trigger.effective_date && <Stop label={text.effective} date={formatDate(w.date)} strong />}
          </ol>
          {!w.effective && <p className="text-label text-ink-3">{text.capturedNote}</p>}
          <Link
            href={outreachHref}
            className="mt-auto inline-flex h-11 items-center justify-center gap-2 rounded-[var(--radius)] border border-accent-strong bg-accent-strong px-4 text-body font-medium text-accent-on transition-colors duration-100 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Send aria-hidden className="size-4" />
            {text.action}
          </Link>
        </div>
      ) : (
        <p className="px-5 py-6 text-body text-ink-2">{text.none}</p>
      )}
    </section>
  );
}
