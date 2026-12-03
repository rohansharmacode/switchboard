"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { StatusDot } from "@/components/ui/status-dot";
import { Tip } from "@/components/ui/tooltip";
import { useTickUp } from "@/components/ui/use-tick-up";
import { copy } from "@/lib/copy";
import { WINDOW_DAYS, initials, type CompetitorSummary, type WindowStatus } from "./derive";

const h = copy.home;

/** Placeholder logo square until components/competitors/CompanyLogo lands: initials monogram. */
export function LogoSlot({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-[var(--radius)] border border-line bg-panel-2 font-mono font-semibold text-ink-2", className)}
      style={{ width: size, height: size, fontSize: size * 0.34 }}
    >
      {initials(name)}
    </span>
  );
}

const BADGE: Record<WindowStatus, string> = {
  act_now: "border-accent-line bg-accent-soft text-accent",
  open: "border-line bg-panel-2 text-ink",
  closing: "border-warn/40 bg-warn-soft text-warn",
  none: "border-line bg-panel-2 text-ink-3",
};

export function WindowBadge({ status }: { status: WindowStatus }) {
  return (
    <Tip content={h.window.rule} focusable={false}>
      <span className={cn("inline-flex h-[22px] items-center gap-1.5 rounded-[var(--radius)] border px-2 text-label font-medium whitespace-nowrap", BADGE[status])}>
        {status === "act_now" && <StatusDot tone="live" pulse />}
        {status === "closing" && <StatusDot tone="warn" />}
        {h.window[status]}
      </span>
    </Tip>
  );
}

function DayCounter({ days }: { days: number }) {
  const shown = useTickUp(Math.abs(days), 0);
  return <span className="num font-mono text-[1.75rem] leading-none font-semibold tracking-[-0.03em] text-ink">{shown}</span>;
}

export function CompetitorCard({ s, href, index }: { s: CompetitorSummary; href: string; index: number }) {
  const { competitor: c, change, latest, days, status, customers, qualified } = s;
  const elapsed = days === undefined ? 0 : Math.min(Math.max(days, 0), WINDOW_DAYS);
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index, 10) * 0.03, ease: [0.16, 1, 0.3, 1] }}
      aria-label={c.name}
      className="card-hover flex flex-col rounded-[var(--radius)] border border-line bg-panel"
    >
      <header className="flex items-center gap-3 px-4 pt-4">
        <LogoSlot name={c.name} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="truncate text-body leading-tight font-semibold text-ink">{c.name}</h2>
          <span className="truncate font-mono text-label text-ink-3">
            {c.domain}
            {c.triggers.length > 0 && <span className="text-ink-3"> / {h.card.triggers(c.triggers.length)}</span>}
          </span>
        </div>
        <WindowBadge status={status} />
      </header>

      <section className="mx-4 mt-4 flex flex-col gap-1.5 border-t border-line pt-3" aria-label={h.card.change}>
        <span className="text-label text-ink-3">{h.card.change}</span>
        {change ? (
          <>
            <p className="text-small font-medium text-ink">{change.magnitude_text}</p>
            <p className="flex flex-col gap-0.5 font-mono text-label">
              <del className="truncate text-ink-3 decoration-danger/70">{change.before_quote}</del>
              <ins className="truncate text-ink no-underline">{change.after_quote}</ins>
            </p>
          </>
        ) : (
          <p className="text-small text-ink-3">{c.history_available ? h.card.noChange : h.card.noHistory}</p>
        )}
      </section>

      {days !== undefined && (
        <section className="mx-4 mt-3 flex flex-col gap-2 border-t border-line pt-3">
          <div className="flex items-end gap-2">
            <DayCounter days={days} />
            <span className="pb-0.5 text-label text-ink-2">{days < 0 ? h.window.daysUntil(-days) : h.window.daysSince(days)}</span>
          </div>
          <div
            role="meter"
            aria-valuemin={0}
            aria-valuemax={WINDOW_DAYS}
            aria-valuenow={elapsed}
            aria-label={days < 0 ? h.window.upcoming : h.window.progress(elapsed, WINDOW_DAYS)}
            className="h-1.5 overflow-hidden rounded-[var(--radius)] bg-viz-track"
          >
            <motion.span
              className={cn("block h-full rounded-[var(--radius)]", status === "closing" ? "bg-warn" : "bg-accent")}
              initial={{ width: 0 }}
              animate={{ width: `${(elapsed / WINDOW_DAYS) * 100}%` }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
          <span className="font-mono text-micro text-ink-3">{days < 0 ? h.window.upcoming : h.window.progress(elapsed, WINDOW_DAYS)}</span>
          {latest && change && latest.id !== change.id && (
            <span className="truncate text-label text-ink-2" title={latest.magnitude_text}>
              {h.window.latest(latest.magnitude_text)}
            </span>
          )}
        </section>
      )}

      <section className="mx-4 mt-3 flex items-center gap-3 border-t border-line pt-3" aria-label={h.card.customers}>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-label text-ink-3">{h.card.customers}</span>
          <span className="text-small font-medium text-ink">
            {customers.length ? h.card.customersCount(customers.length, qualified) : h.card.noCustomers}
          </span>
        </div>
        <div className="flex -space-x-1.5">
          {customers.slice(0, 4).map((p) => (
            <Tip key={p.id} content={`${p.company}: ${p.intent_score}`} focusable={false}>
              <span className="rounded-[var(--radius)] ring-2 ring-panel">
                <LogoSlot name={p.company} size={26} />
              </span>
            </Tip>
          ))}
        </div>
      </section>

      <footer className="mt-auto flex items-center gap-2 p-4">
        <Link href={href} className={cn(buttonVariants({ variant: "primary", size: "sm" }), "group flex-1")}>
          {h.card.open}
          <ArrowRight aria-hidden className="transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link href={href.replace(/\/competitors.*$/, "/prospects")} className={buttonVariants({ variant: "secondary", size: "sm" })}>
          <Users aria-hidden />
          {h.card.prospects}
        </Link>
      </footer>
    </motion.article>
  );
}
