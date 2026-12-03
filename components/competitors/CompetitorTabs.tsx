"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react";
import { Tabs as TabsPrimitive } from "radix-ui";
import type { Competitor, Prospect } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { cn } from "@/components/ui/cn";
import { CompanyLogo } from "@/components/competitors/CompanyLogo";
import { DifferencesCard } from "@/components/competitors/DifferencesCard";
import { WindowCard } from "@/components/competitors/WindowCard";
import { CompetitorCustomers } from "@/components/competitors/CompetitorCustomers";
import { latestWindow, usesCompetitor } from "@/components/competitors/window";

const text = copy.competitorTabs;
const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** One tab per competitor: what changed, when to act, and which of their customers to take. */
export function CompetitorTabs({
  campaignId,
  competitors,
  prospects,
}: {
  campaignId: string;
  competitors: Competitor[];
  prospects: Prospect[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [now] = useState(() => new Date());

  const rows = useMemo(
    () =>
      competitors.map((c) => ({
        competitor: c,
        window: latestWindow(c, now),
        customers: prospects.filter((p) => usesCompetitor(p.competitor_used, c)),
      })),
    [competitors, prospects, now],
  );

  const fromUrl = params.get("c");
  const active = rows.some((r) => r.competitor.domain === fromUrl) ? fromUrl! : rows[0]?.competitor.domain;
  const index = rows.findIndex((r) => r.competitor.domain === active);

  function select(domain: string) {
    const next = new URLSearchParams(params.toString());
    next.set("c", domain);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if ((e.target as HTMLElement | null)?.getAttribute("role") === "tab") return; // Radix moves focus itself.
      const next = rows[index + (e.key === "ArrowRight" ? 1 : -1)];
      if (next) {
        e.preventDefault();
        select(next.competitor.domain);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const outreachHref = `/c/${campaignId}/outreach`;
  const prospectsHref = `/c/${campaignId}/prospects`;

  return (
    <MotionConfig reducedMotion="user">
      <TabsPrimitive.Root value={active} onValueChange={select} className="flex flex-col gap-5">
        <LayoutGroup id="competitor-tabs">
          <TabsPrimitive.List
            aria-label={text.tabsLabel}
            title={text.keysHint}
            className="flex gap-1 overflow-x-auto border-b border-line [mask-image:linear-gradient(to_right,black_92%,transparent)] [scrollbar-width:none]"
          >
            {rows.map(({ competitor: c, window: w, customers }) => {
              const on = c.domain === active;
              return (
                <TabsPrimitive.Trigger
                  key={c.domain}
                  value={c.domain}
                  className={cn(
                    "relative flex shrink-0 items-center gap-2.5 rounded-t-[var(--radius)] px-4 pt-3 pb-3.5 text-body font-medium whitespace-nowrap transition-colors duration-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
                    on ? "text-ink" : "text-ink-2 hover:bg-panel-2 hover:text-ink",
                  )}
                >
                  <CompanyLogo domain={c.domain} name={c.name} size="sm" />
                  <span>{c.name}</span>
                  {w?.status === "act_now" && (
                    <span aria-hidden className="relative inline-flex size-1.5">
                      <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-50 [animation-duration:1.8s] motion-reduce:hidden" />
                      <span className="relative size-1.5 rounded-full bg-accent" />
                    </span>
                  )}
                  <span className="num rounded-[var(--radius)] border border-line px-1.5 font-mono text-micro text-ink-2 tabular-nums">
                    {customers.length}
                  </span>
                  {on && (
                    <motion.span
                      layoutId="competitor-tab-underline"
                      transition={SPRING}
                      aria-hidden
                      className="absolute inset-x-0 -bottom-px h-0.5 bg-accent"
                    />
                  )}
                </TabsPrimitive.Trigger>
              );
            })}
          </TabsPrimitive.List>
        </LayoutGroup>

        <AnimatePresence mode="popLayout" initial={false}>
          {rows
            .filter((r) => r.competitor.domain === active)
            .map(({ competitor: c, window: w, customers }) => (
              <TabsPrimitive.Content key={c.domain} value={c.domain} forceMount asChild>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex flex-col gap-4 focus-visible:outline-none"
                >
                  <div className="flex flex-wrap items-center gap-4">
                    <CompanyLogo domain={c.domain} name={c.name} size="lg" />
                    <div className="flex min-w-0 flex-col">
                      <h2 className="text-title leading-tight font-semibold tracking-tight text-ink">{c.name}</h2>
                      <a
                        href={`https://${c.domain}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-small text-ink-3 hover:text-accent"
                      >
                        {c.domain}
                      </a>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <DifferencesCard competitor={c} className="lg:col-span-7" />
                    <WindowCard window={w} outreachHref={outreachHref} className="lg:col-span-5" />
                  </div>
                  <CompetitorCustomers prospects={customers} outreachHref={outreachHref} prospectsHref={prospectsHref} />
                </motion.div>
              </TabsPrimitive.Content>
            ))}
        </AnimatePresence>
      </TabsPrimitive.Root>
    </MotionConfig>
  );
}
