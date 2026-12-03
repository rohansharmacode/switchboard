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
    <nav aria-label="Campaign" className="flex gap-1 border-b border-rule-soft">
      {tabs.map((t) => {
        const active = t.href === base ? pathname === base : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative -mb-px flex h-11 items-center rounded-t-box px-4 text-small font-medium transition-colors",
              active ? "text-ink" : "text-ink-3 hover:bg-paper-2 hover:text-ink",
            )}
          >
            {t.label}
            {active && (
              <motion.span
                layoutId="campaign-tab"
                aria-hidden
                className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
