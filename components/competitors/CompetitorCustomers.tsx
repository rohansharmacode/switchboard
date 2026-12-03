"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Send } from "lucide-react";
import type { Prospect } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { cn } from "@/components/ui/cn";
import { useTickUp } from "@/components/ui/use-tick-up";
import { StatusBadge } from "@/components/prospects/StatusBadge";
import { CompanyLogo } from "@/components/competitors/CompanyLogo";
import { labelClass, panelClass } from "@/components/competitors/DifferencesCard";

const text = copy.competitorTabs.customers;
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

function IntentBar({ score }: { score: number }) {
  const shown = useTickUp(score, 0);
  return (
    <div className="flex items-center gap-3">
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
        aria-label={text.intent}
        className="h-2 w-full min-w-24 overflow-hidden rounded-[var(--radius)] bg-panel-2"
      >
        <motion.div
          className={cn("h-full", score >= 60 ? "bg-accent" : "bg-ink-3")}
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 0.7, ease: EASE_OUT }}
        />
      </div>
      <span className="num w-9 text-right font-mono text-body font-medium tabular-nums text-ink">{shown}</span>
    </div>
  );
}

export function CompetitorCustomers({
  prospects,
  outreachHref,
  prospectsHref,
  className,
}: {
  prospects: Prospect[];
  outreachHref: string;
  prospectsHref: string;
  className?: string;
}) {
  const rows = [...prospects].sort((a, b) => b.intent_score - a.intent_score);
  return (
    <section aria-label={text.title} className={cn(panelClass, "flex flex-col", className)}>
      <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
        <h2 className="text-lead font-semibold tracking-tight text-ink">{text.title}</h2>
        <span className="num font-mono text-small text-ink-2">{rows.length}</span>
      </header>
      {rows.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-6">
          <p className="text-body text-ink-2">{text.empty}</p>
          <Link href={prospectsHref} className="text-small font-medium text-accent hover:underline">
            {text.emptyAction}
          </Link>
        </div>
      ) : (
        <>
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_8rem_11rem] gap-4 border-b border-line px-5 py-2 md:grid">
            <span className={labelClass}>{copy.prospects.columns.company}</span>
            <span className={labelClass}>{text.intent}</span>
            <span className={labelClass}>{text.status}</span>
            <span />
          </div>
          <ul className="flex flex-col">
            {rows.map((p, i) => (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT, delay: Math.min(i, 10) * 0.03 }}
                className="grid min-h-14 grid-cols-1 items-center gap-3 border-t border-line px-5 py-3 first:border-t-0 hover:bg-panel-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_8rem_11rem] md:gap-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CompanyLogo domain={p.domain} name={p.company} size="md" />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-body font-medium text-ink">{p.company}</span>
                    <span className="truncate font-mono text-micro text-ink-3">{p.domain}</span>
                  </div>
                </div>
                <IntentBar score={p.intent_score} />
                <div>
                  <StatusBadge status={p.status} />
                </div>
                <Link
                  href={outreachHref}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-[var(--radius)] border border-line px-3 text-small font-medium text-ink transition-colors duration-100 hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <Send aria-hidden className="size-3.5" />
                  {text.open}
                </Link>
              </motion.li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
