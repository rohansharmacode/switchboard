"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, CirclePlus, Send, Target, Users, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";

type Item = {
  label: string;
  icon: LucideIcon;
  /** Builds the link. Returns undefined when the item needs a campaign and none is open. */
  href: (campaignId?: string) => string | undefined;
};

const ITEMS: Item[] = [
  { label: "New campaign", icon: CirclePlus, href: () => "/" },
  { label: "Run", icon: Activity, href: (id) => (id ? `/c/${id}` : undefined) },
  { label: "Competitors", icon: Target, href: (id) => (id ? `/c/${id}/competitors` : undefined) },
  { label: "Prospects", icon: Users, href: (id) => (id ? `/c/${id}/prospects` : undefined) },
  { label: "Outreach", icon: Send, href: (id) => (id ? `/c/${id}/outreach` : undefined) },
  { label: "Wallet", icon: Wallet, href: () => "/wallet" },
];

/** Light left navigation with ghost rows. Visual only: reads the path, fetches nothing. */
export function Sidenav() {
  return (
    <Suspense fallback={<SidenavView pathname="" />}>
      <SidenavWithPath />
    </Suspense>
  );
}

function SidenavWithPath() {
  return <SidenavView pathname={usePathname() ?? "/"} />;
}

function SidenavView({ pathname }: { pathname: string }) {
  const campaignId = /^\/c\/([^/]+)/.exec(pathname)?.[1];

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[240px] flex-col bg-paper-2 px-3 py-5 lg:flex">
      <Link href="/" className="flex h-10 items-center px-3 text-lead font-semibold tracking-[-0.02em] text-ink">
        Switchboard
      </Link>
      <nav aria-label="Main" className="mt-6 flex flex-col gap-0.5">
        {ITEMS.map(({ label, icon: Icon, href }) => {
          const to = href(campaignId);
          const active = to !== undefined && pathname === to;
          const body = (
            <>
              <Icon aria-hidden className={cn("size-[1.1rem] shrink-0", active ? "text-accent" : "text-ink-2")} />
              <span className={cn("text-small", active ? "font-semibold text-ink" : "font-medium text-ink-2")}>{label}</span>
            </>
          );
          const row = "flex items-center gap-3 rounded-box px-3 py-2";
          if (!to) {
            return (
              <span key={label} aria-disabled className={cn(row, "opacity-45")}>
                {body}
              </span>
            );
          }
          return (
            <Link
              key={label}
              href={to}
              aria-current={active ? "page" : undefined}
              className={cn(row, active ? "bg-paper ring-1 ring-rule-soft" : "hover:bg-ink/5")}
            >
              {body}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
