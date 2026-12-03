"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, CirclePlus, Search, Send, Target, Users, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Kbd } from "@/components/ui/kbd";
import { StatusDot } from "@/components/ui/status-dot";
import { Tip } from "@/components/ui/tooltip";
import { copy } from "@/lib/copy";
import { openPalette } from "./CommandPalette";
import { Logo } from "./Logo";

type Item = {
  label: string;
  icon: LucideIcon;
  /** Builds the link. Returns undefined when the item needs a campaign and none is open. */
  href: (campaignId?: string) => string | undefined;
  /** Matches nested routes too, for example a prospect drawer. */
  prefix?: boolean;
};

const n = copy.shell.nav;
const WORKSPACE: Item[] = [
  { label: n.newCampaign, icon: CirclePlus, href: () => "/" },
  { label: n.wallet, icon: Wallet, href: () => "/wallet", prefix: true },
];
const CAMPAIGN: Item[] = [
  { label: n.run, icon: Activity, href: (id) => (id ? `/c/${id}` : undefined) },
  { label: n.competitors, icon: Target, href: (id) => (id ? `/c/${id}/competitors` : undefined), prefix: true },
  { label: n.prospects, icon: Users, href: (id) => (id ? `/c/${id}/prospects` : undefined), prefix: true },
  { label: n.outreach, icon: Send, href: (id) => (id ? `/c/${id}/outreach` : undefined), prefix: true },
];

export const API_MODE = process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

/** Left navigation. Visual only: reads the path, fetches nothing. */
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

function NavRow({ item, pathname, campaignId }: { item: Item; pathname: string; campaignId?: string }) {
  const { label, icon: Icon, href, prefix } = item;
  const to = href(campaignId);
  const active = to !== undefined && (pathname === to || (!!prefix && pathname.startsWith(`${to}/`)));
  const body = (
    <>
      <Icon aria-hidden className={cn("size-4 shrink-0", active ? "text-accent" : "text-ink-3 group-hover:text-ink-2")} />
      <span className={cn("text-small", active ? "font-semibold text-ink" : "font-medium text-ink-2 group-hover:text-ink")}>
        {label}
      </span>
    </>
  );
  const row = "group relative flex h-9 items-center gap-3 rounded-box px-3 transition-colors duration-150";
  if (!to) {
    return (
      <span aria-disabled title={n.noCampaign} className={cn(row, "cursor-not-allowed opacity-40")}>
        {body}
      </span>
    );
  }
  return (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className={cn(row, active ? "bg-paper shadow-[0_0_0_1px_var(--rule-soft)]" : "hover:bg-ink/[0.04]")}
    >
      {active && <span aria-hidden className="absolute top-2 bottom-2 -left-3 w-0.5 rounded-full bg-accent" />}
      {body}
    </Link>
  );
}

function SidenavView({ pathname }: { pathname: string }) {
  const campaignId = /^\/c\/([^/]+)/.exec(pathname)?.[1];

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[var(--sidenav-w)] flex-col px-3 pt-4 pb-4 lg:flex">
      <Link href="/" className="flex h-10 items-center rounded-box px-3">
        <Logo />
      </Link>

      <button
        type="button"
        onClick={openPalette}
        className="mt-5 flex h-9 items-center gap-2 rounded-box border border-rule-soft bg-paper px-3 text-left text-small text-ink-3 transition-colors hover:border-rule hover:text-ink-2"
      >
        <Search aria-hidden className="size-4" />
        <span className="flex-1">{copy.shell.search}</span>
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </button>

      <nav aria-label={n.main} className="mt-6 flex flex-col gap-6">
        <div className="flex flex-col gap-0.5">
          <p className="mono-label px-3 pb-2">{n.workspace}</p>
          {WORKSPACE.map((item) => (
            <NavRow key={item.label} item={item} pathname={pathname} />
          ))}
        </div>
        <div className="flex flex-col gap-0.5">
          <p className="mono-label flex items-center justify-between gap-2 px-3 pb-2">
            {n.campaign}
            {campaignId && (
              <span className="truncate font-mono text-micro tracking-normal normal-case text-ink-3">{campaignId}</span>
            )}
          </p>
          {CAMPAIGN.map((item) => (
            <NavRow key={item.label} item={item} pathname={pathname} campaignId={campaignId} />
          ))}
        </div>
      </nav>

      <div className="mt-auto px-3">
        <Tip content={copy.shell.apiModeTooltip} side="right">
          <span className="inline-flex items-center gap-2 font-mono text-micro tracking-[0.06em] text-ink-2 uppercase">
            <StatusDot tone={API_MODE === "live" ? "good" : "warn"} />
            {copy.shell.apiMode[API_MODE]}
          </span>
        </Tip>
      </div>
    </aside>
  );
}
