"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Activity,
  ChevronRight,
  History,
  LayoutGrid,
  ReceiptText,
  Search,
  Send,
  Target,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/components/ui/cn";
import { StatusDot } from "@/components/ui/status-dot";
import { Tip } from "@/components/ui/tooltip";
import { copy } from "@/lib/copy";
import { useCompetitors } from "@/lib/api/queries";
import { CompanyLogo } from "@/components/competitors/CompanyLogo";
import { openPalette } from "./CommandPalette";
import { Logo } from "./Logo";
import { recordVisit, useOpenCampaignId, useRecent } from "./recent";

type Item = {
  label: string;
  icon: LucideIcon;
  /** Builds the link. Returns undefined when the item needs a campaign and none is open. */
  href: (campaignId?: string) => string | undefined;
  /** Matches nested routes too. */
  prefix?: boolean;
  /** Shows a dropdown with one row per competitor. */
  expand?: boolean;
};

const n = copy.shell.nav;
const GROUPS: { label: string; items: Item[]; campaign?: boolean }[] = [
  {
    label: n.campaigns,
    campaign: true,
    items: [
      { label: n.competitors, icon: Target, href: (id) => (id ? `/c/${id}/competitors` : undefined), prefix: true, expand: true },
      { label: n.prospects, icon: Users, href: (id) => (id ? `/c/${id}/prospects` : undefined), prefix: true },
      { label: n.outreach, icon: Send, href: (id) => (id ? `/c/${id}/outreach` : undefined), prefix: true },
      { label: n.run, icon: Activity, href: (id) => (id ? `/c/${id}` : undefined) },
    ],
  },
  { label: n.console, items: [{ label: n.consoleHome, icon: LayoutGrid, href: () => "/" }] },
  {
    label: n.billing,
    items: [
      { label: n.wallet, icon: Wallet, href: () => "/wallet", prefix: true },
      { label: n.priceList, icon: ReceiptText, href: () => "/pricing" },
    ],
  },
];

const SCREEN: Record<string, string> = { competitors: n.competitors, prospects: n.prospects, outreach: n.outreach };

/** Label for the recently visited list. Null for pages not worth listing. */
function visitLabel(pathname: string): { label: string; campaignId?: string } | null {
  const m = /^\/c\/([^/]+)(?:\/([^/]+))?/.exec(pathname);
  if (m) return { label: `${m[2] ? (SCREEN[m[2]] ?? m[2]) : n.run}`, campaignId: m[1] };
  if (pathname.startsWith("/wallet")) return { label: n.wallet };
  if (pathname === "/pricing") return { label: n.priceList };
  if (pathname === "/new") return { label: n.newCampaign };
  return null;
}

export const API_MODE = process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

/** Left navigation grouped like console services. Reads the path, fetches nothing. */
export function Sidenav() {
  return (
    <Suspense fallback={<SidenavView pathname="" campaignId={undefined} />}>
      <SidenavWithPath />
    </Suspense>
  );
}

function SidenavWithPath() {
  const pathname = usePathname() ?? "/";
  useEffect(() => {
    const v = visitLabel(pathname);
    if (v) recordVisit({ href: pathname, ...v });
  }, [pathname]);
  // Off a campaign route, campaign links point at the campaign opened last (or the replay).
  const lastOpen = useOpenCampaignId();
  const routeId = /^\/c\/([^/]+)/.exec(pathname)?.[1];
  return <SidenavView pathname={pathname} campaignId={routeId ?? lastOpen} />;
}

/** One look for every row in the sidebar: same height, indent, type and states. */
const ROW = "group relative flex h-10 w-full min-w-0 items-center gap-3 rounded-box px-2.5 text-body font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";
const ROW_IDLE = "text-ink-2 hover:bg-panel-2 hover:text-ink";
const ROW_ACTIVE = "bg-panel-2 text-ink";
const ICON = "size-5 shrink-0";

function ActiveBar() {
  return <span aria-hidden className="absolute top-2 bottom-2 -left-3 w-0.5 rounded-full bg-accent" />;
}

/** Dropdown under Competitors: every competitor in the open campaign, with its logo. */
function CompetitorList({ campaignId, pathname }: { campaignId: string; pathname: string }) {
  const { data, isLoading } = useCompetitors(campaignId);
  const selected = useSearchParams().get("c");
  const base = `/c/${campaignId}/competitors`;
  const onTabs = pathname === base;
  const list = data ?? [];
  if (isLoading) return <p className="flex h-10 items-center pl-[42px] text-small text-ink-3">{n.competitorsLoading}</p>;
  if (list.length === 0) return <p className="flex h-10 items-center pl-[42px] text-small text-ink-3">{n.competitorsEmpty}</p>;
  return (
    <ul className="flex flex-col gap-0.5 pl-8">
      {list.map((c, i) => {
        const active = onTabs && (selected ? selected === c.domain : i === 0);
        return (
          <li key={c.domain}>
            <Link
              href={`${base}?c=${encodeURIComponent(c.domain)}`}
              aria-current={active ? "page" : undefined}
              className={cn(ROW, active ? ROW_ACTIVE : ROW_IDLE)}
            >
              <CompanyLogo domain={c.domain} name={c.name} size={18} />
              <span className="truncate">{c.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NavRow({ item, pathname, campaignId }: { item: Item; pathname: string; campaignId?: string }) {
  const { label, icon: Icon, href, prefix } = item;
  const to = href(campaignId);
  // With the dropdown open, the competitor row underneath carries the highlight.
  const parent = !!item.expand && !!campaignId;
  const active = to !== undefined && (pathname === to || (!!prefix && pathname.startsWith(`${to}/`)));
  const body = (
    <>
      <Icon aria-hidden className={cn(ICON, active ? "text-accent" : "text-ink-3 group-hover:text-ink-2")} />
      <span className="truncate">{label}</span>
    </>
  );
  if (!to) {
    return (
      <span aria-disabled title={n.noCampaign} className={cn(ROW, "cursor-not-allowed text-ink-2 opacity-40")}>
        {body}
      </span>
    );
  }
  const link = (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className={cn(ROW, active && !parent ? ROW_ACTIVE : active ? "text-ink hover:bg-panel-2" : ROW_IDLE)}
    >
      {active && !parent && <ActiveBar />}
      {body}
    </Link>
  );
  if (!item.expand || !campaignId) return link;
  return <ExpandRow link={link} label={label} campaignId={campaignId} pathname={pathname} />;
}

function ExpandRow({
  link,
  label,
  campaignId,
  pathname,
}: {
  link: React.ReactNode;
  label: string;
  campaignId: string;
  pathname: string;
}) {
  // Open by default; the chevron folds it.
  const [folded, setFolded] = useState(false);
  const open = !folded;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-0.5">
        <div className="min-w-0 flex-1">{link}</div>
        <button
          type="button"
          onClick={() => setFolded(open)}
          aria-expanded={open}
          aria-label={open ? n.hideCompetitors(label) : n.showCompetitors(label)}
          className="flex size-10 shrink-0 items-center justify-center rounded-box text-ink-3 transition-colors hover:bg-panel-2 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          <ChevronRight aria-hidden className={cn("size-4 transition-transform duration-150", open && "rotate-90")} />
        </button>
      </div>
      {open && <CompetitorList campaignId={campaignId} pathname={pathname} />}
    </div>
  );
}

function Recent({ pathname }: { pathname: string }) {
  const recent = useRecent().filter((e) => e.href !== pathname).slice(0, 4);
  return (
    <div className="flex flex-col gap-0.5">
      <p className="mono-label px-2.5 pb-1.5">{n.recent}</p>
      {recent.length === 0 ? (
        <p className="px-2.5 text-label text-ink-3">{n.recentEmpty}</p>
      ) : (
        recent.map((e) => (
          <Link key={e.href} href={e.href} title={e.campaignId} className={cn(ROW, ROW_IDLE)}>
            <History aria-hidden className={cn(ICON, "text-ink-3 group-hover:text-ink-2")} />
            <span className="truncate">{e.label}</span>
          </Link>
        ))
      )}
    </div>
  );
}

function SidenavView({ pathname, campaignId }: { pathname: string; campaignId: string | undefined }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[var(--sidenav-w)] flex-col overflow-y-auto px-3 pt-4 pb-4 lg:flex">
      <Link href="/" className="flex h-10 items-center rounded-box px-2.5">
        <Logo />
      </Link>

      {/* Same box, icon size and gap as the nav rows, so icon and label share their columns. */}
      <button
        type="button"
        onClick={openPalette}
        className="mt-3 flex h-10 items-center gap-3 rounded-box border border-rule-soft bg-paper pr-2.5 pl-[calc(--spacing(2.5)-1px)] text-left text-body text-ink-3 transition-colors hover:border-rule hover:text-ink-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        <Search aria-hidden className="size-5 shrink-0" />
        <span className="flex-1 truncate">{copy.shell.search}</span>
      </button>

      <nav aria-label={n.main} className="mt-6 flex flex-col gap-6">
        {GROUPS.map((g) => (
          <div key={g.label} className="flex flex-col gap-0.5">
            <p className="mono-label px-2.5 pb-1.5" title={g.campaign ? campaignId : undefined}>
              {g.label}
            </p>
            {g.items.map((item) => (
              <NavRow key={item.label} item={item} pathname={pathname} campaignId={campaignId} />
            ))}
          </div>
        ))}
        <Recent pathname={pathname} />
      </nav>

      <div className="mt-auto px-2.5 pt-4">
        <Tip content={copy.shell.apiModeTooltip} side="right">
          <span className="inline-flex items-center gap-2 font-mono text-micro text-ink-2">
            <StatusDot tone={API_MODE === "live" ? "good" : "warn"} />
            {copy.shell.apiMode[API_MODE]}
          </span>
        </Tip>
      </div>
    </aside>
  );
}
