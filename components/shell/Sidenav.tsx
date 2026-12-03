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
import { Kbd } from "@/components/ui/kbd";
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

/** Dropdown under Competitors: every competitor in the open campaign, with its logo. */
function CompetitorList({ campaignId, pathname }: { campaignId: string; pathname: string }) {
  const { data, isLoading } = useCompetitors(campaignId);
  const selected = useSearchParams().get("c");
  const base = `/c/${campaignId}/competitors`;
  const onTabs = pathname === base;
  const list = data ?? [];
  if (isLoading) return <p className="py-1 pl-10 text-label text-ink-3">{n.competitorsLoading}</p>;
  if (list.length === 0) return <p className="py-1 pl-10 text-label text-ink-3">{n.competitorsEmpty}</p>;
  return (
    <ul className="ml-5 flex flex-col gap-0.5 border-l border-line py-0.5 pl-2">
      {list.map((c, i) => {
        const active = onTabs && (selected ? selected === c.domain : i === 0);
        return (
          <li key={c.domain}>
            <Link
              href={`${base}?c=${encodeURIComponent(c.domain)}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-7 items-center gap-2 rounded-box px-2 text-small transition-colors duration-150",
                active ? "bg-panel-2 font-semibold text-ink" : "text-ink-2 hover:bg-ink/[0.04] hover:text-ink",
              )}
            >
              <CompanyLogo domain={c.domain} name={c.name} size="sm" />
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
  const active = to !== undefined && (pathname === to || (!!prefix && pathname.startsWith(`${to}/`)));
  const body = (
    <>
      <Icon aria-hidden className={cn("size-4 shrink-0", active ? "text-accent" : "text-ink-3 group-hover:text-ink-2")} />
      <span className={cn("truncate text-small", active ? "font-semibold text-ink" : "font-medium text-ink-2 group-hover:text-ink")}>
        {label}
      </span>
    </>
  );
  const row = "group relative flex h-8 items-center gap-3 rounded-box px-3 transition-colors duration-150";
  if (!to) {
    return (
      <span aria-disabled title={n.noCampaign} className={cn(row, "cursor-not-allowed opacity-40")}>
        {body}
      </span>
    );
  }
  const link = (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className={cn(row, "flex-1", active ? "bg-paper shadow-[0_0_0_1px_var(--rule-soft)]" : "hover:bg-ink/[0.04]")}
    >
      {active && <span aria-hidden className="absolute top-1.5 bottom-1.5 -left-3 w-0.5 rounded-full bg-accent" />}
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
      <div className="flex items-center gap-1">
        {link}
        <button
          type="button"
          onClick={() => setFolded(open)}
          aria-expanded={open}
          aria-label={open ? n.hideCompetitors(label) : n.showCompetitors(label)}
          className="flex size-8 shrink-0 items-center justify-center rounded-box text-ink-3 hover:bg-ink/[0.04] hover:text-ink"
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
      <p className="mono-label flex items-center gap-2 px-3 pb-1.5">
        <History aria-hidden className="size-3" />
        {n.recent}
      </p>
      {recent.length === 0 ? (
        <p className="px-3 text-label text-ink-3">{n.recentEmpty}</p>
      ) : (
        recent.map((e) => (
          <Link
            key={e.href}
            href={e.href}
            className="flex h-8 items-center gap-2 rounded-box px-3 text-small text-ink-2 hover:bg-ink/[0.04] hover:text-ink"
          >
            <span className="truncate">{e.label}</span>
            {e.campaignId && <span className="ml-auto truncate font-mono text-micro text-ink-3">{e.campaignId}</span>}
          </Link>
        ))
      )}
    </div>
  );
}

function SidenavView({ pathname, campaignId }: { pathname: string; campaignId: string | undefined }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[var(--sidenav-w)] flex-col overflow-y-auto px-3 pt-4 pb-4 lg:flex">
      <Link href="/" className="flex h-10 items-center rounded-box px-3">
        <Logo />
      </Link>

      <button
        type="button"
        onClick={openPalette}
        className="mt-4 flex h-9 items-center gap-2 rounded-box border border-rule-soft bg-paper px-3 text-left text-small text-ink-3 transition-colors hover:border-rule hover:text-ink-2"
      >
        <Search aria-hidden className="size-4" />
        <span className="flex-1">{copy.shell.search}</span>
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </button>

      <nav aria-label={n.main} className="mt-5 flex flex-col gap-5">
        {GROUPS.map((g) => (
          <div key={g.label} className="flex flex-col gap-0.5">
            <p className="mono-label flex items-center justify-between gap-2 px-3 pb-1.5">
              {g.label}
              {g.campaign && campaignId && (
                <span className="truncate font-mono text-micro tracking-normal normal-case text-ink-3">{campaignId}</span>
              )}
            </p>
            {g.items.map((item) => (
              <NavRow key={item.label} item={item} pathname={pathname} campaignId={campaignId} />
            ))}
          </div>
        ))}
        <Recent pathname={pathname} />
      </nav>

      <div className="mt-auto px-3 pt-4">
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
