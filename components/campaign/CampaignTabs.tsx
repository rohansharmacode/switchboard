"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

export function CampaignTabs({ id }: { id: string }) {
  const pathname = usePathname();
  const base = `/c/${id}`;
  const tabs = [
    { href: base, label: copy.campaign.tabs.run },
    { href: `${base}/competitors`, label: copy.campaign.tabs.competitors },
    { href: `${base}/prospects`, label: copy.campaign.tabs.prospects },
    { href: `${base}/outreach`, label: copy.campaign.tabs.outreach },
  ];
  return (
    // Scrolls sideways on narrow screens instead of pushing the page wider.
    <nav aria-label="Campaign" className="-mx-4 flex gap-1 overflow-x-auto border-b border-rule-soft px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => {
        const active = t.href === base ? pathname === base : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative -mb-px flex h-11 shrink-0 items-center rounded-t-box px-3 text-small font-medium whitespace-nowrap transition-colors sm:px-4",
              active ? "text-ink" : "text-ink-3 hover:bg-paper-2 hover:text-ink",
            )}
          >
            {t.label}
            {active && (
              <motion.span
                layoutId="campaign-tab"
                aria-hidden
                className="absolute inset-x-3 bottom-0 h-0.5 bg-accent"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
