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

/** Left glass navigation in the Vision UI style. Visual only: reads the path, fetches nothing. */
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
    <aside className="glass fixed inset-y-4 left-4 z-40 hidden w-[264px] flex-col px-4 py-7 lg:flex">
      <Link href="/" className="px-3 text-center text-small font-bold tracking-[0.18em] text-ink uppercase">
        Switchboard
      </Link>
      <div aria-hidden className="divider-fade mt-7 mb-6" />
      <nav aria-label="Main" className="flex flex-col gap-1.5">
        {ITEMS.map(({ label, icon: Icon, href }) => {
          const to = href(campaignId);
          const active = to !== undefined && pathname === to;
          const body = (
            <>
              <span aria-hidden className={cn("icon-box size-10", active ? "bg-accent-fill" : "bg-paper-2 text-accent")}>
                <Icon className="size-5" />
              </span>
              <span className={cn("text-small text-ink", active ? "font-bold" : "font-medium")}>{label}</span>
            </>
          );
          const row = "flex items-center gap-4 rounded-panel px-3 py-2.5";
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
              className={cn(row, active ? "bg-paper-2" : "hover:bg-white/[0.04]")}
            >
              {body}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
