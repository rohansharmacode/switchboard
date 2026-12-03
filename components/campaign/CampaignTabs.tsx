"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
    <nav aria-label="Campaign" className="flex border-b border-rule">
      {tabs.map((t) => {
        const active = t.href === base ? pathname === base : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "label -mb-px border-b-2 border-transparent px-5 py-3 text-ink-3 hover:text-ink",
              active && "border-accent text-ink",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
