"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Activity,
  ChevronRight,
  Home,
  Menu,
  Plus,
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
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { StatusDot, type DotTone } from "@/components/ui/status-dot";
import { Tip } from "@/components/ui/tooltip";
import { copy } from "@/lib/copy";
import { useCampaign, useCompetitors } from "@/lib/api/queries";
import type { Campaign } from "@/lib/api/types";
import { CompanyLogo } from "@/components/competitors/CompanyLogo";
import { openPalette } from "./CommandPalette";
import { Logo } from "./Logo";
import { recordVisit, useKnownCampaignIds } from "./recent";

type Item = {
  label: string;
  icon: LucideIcon;
  href: string;
  /** Matches nested routes too. */
  prefix?: boolean;
  /** Shows a dropdown with one row per competitor. */
  expand?: boolean;
};

const n = copy.shell.nav;
const RECENT_MAX = 4;

/** The open campaign's pages, in the same order as the tabs on the campaign screen. */
const campaignItems = (id: string): Item[] => [
  { label: n.run, icon: Activity, href: `/c/${id}` },
  { label: n.competitors, icon: Target, href: `/c/${id}/competitors`, prefix: true, expand: true },
  { label: n.prospects, icon: Users, href: `/c/${id}/prospects`, prefix: true },
  { label: n.outreach, icon: Send, href: `/c/${id}/outreach`, prefix: true },
];

const BILLING: Item[] = [
  { label: n.wallet, icon: Wallet, href: "/wallet", prefix: true },
  { label: n.priceList, icon: ReceiptText, href: "/pricing" },
];

const SCREEN: Record<string, string> = { competitors: n.competitors, prospects: n.prospects, outreach: n.outreach };

/** Label for the visit history that feeds "recent campaigns". Null for pages not worth keeping. */
function visitLabel(pathname: string): { label: string; campaignId?: string } | null {
  const m = /^\/c\/([^/]+)(?:\/([^/]+))?/.exec(pathname);
  if (m) return { label: `${m[2] ? (SCREEN[m[2]] ?? m[2]) : n.run}`, campaignId: m[1] };
  if (pathname.startsWith("/wallet")) return { label: n.wallet };
  if (pathname === "/pricing") return { label: n.priceList };
  if (pathname === "/new") return { label: n.newCampaign };
  return null;
}

export const API_MODE = process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

const STATUS_TONE: Record<Campaign["status"], DotTone> = {
  queued: "idle",
  running: "live",
  done: "good",
  failed: "bad",
  paused_payment: "warn",
};

const timeFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "⌘" on Apple devices, "Ctrl" elsewhere. Starts as ⌘ on the server so the markup matches, then corrects. */
function useModKey(): string {
  return useSyncExternalStore(
    () => () => {},
    () => (/Mac|iPhone|iPad|iPod/.test(navigator.platform) ? "⌘" : "Ctrl"),
    () => "⌘",
  );
}

/** Desktop sidebar. Below the lg breakpoint the same content opens from the header menu button. */
export function Sidenav() {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[var(--sidenav-w)] flex-col overflow-y-auto px-3 pt-4 pb-4 lg:flex">
      <Suspense fallback={<NavContent pathname="" />}>
        <NavWithPath />
      </Suspense>
    </aside>
  );
}

/** Header button that opens the navigation as a drawer on small screens. */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={n.openMenu}
        className="grid size-9 shrink-0 place-items-center rounded-box border border-rule-soft bg-paper text-ink-2 transition-colors hover:border-rule hover:text-ink focus-visible:outline-2 focus-visible:outline-accent lg:hidden"
      >
        <Menu aria-hidden className="size-4" />
      </SheetTrigger>
      <SheetContent side="left" aria-describedby={undefined} className="w-[min(320px,88vw)] px-3 pt-4 pb-4">
        <SheetTitle className="sr-only">{n.main}</SheetTitle>
        <Suspense fallback={<NavContent pathname="" />}>
          <NavWithPath onNavigate={() => setOpen(false)} />
        </Suspense>
      </SheetContent>
    </Sheet>
  );
}

function NavWithPath({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname() ?? "/";
  useEffect(() => {
    const v = visitLabel(pathname);
    if (v) recordVisit({ href: pathname, ...v });
  }, [pathname]);
  // Off a campaign route, the campaign section shows the campaign opened last.
  const known = useKnownCampaignIds();
  const routeId = /^\/c\/([^/]+)/.exec(pathname)?.[1];
  return <NavContent pathname={pathname} campaignId={routeId ?? known[0]} recentIds={known} onNavigate={onNavigate} />;
}

/** One look for every row in the sidebar: same height, indent, type and states. */
const ROW = "group relative flex h-10 w-full min-w-0 items-center gap-3 rounded-box px-2.5 text-body font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";
const ROW_IDLE = "text-ink-2 hover:bg-panel-2 hover:text-ink";
const ROW_ACTIVE = "bg-panel-2 text-ink";
const ICON = "size-5 shrink-0";
const SECTION = "mono-label px-2.5 pb-1.5";

function ActiveBar() {
  return <span aria-hidden className="absolute top-2 bottom-2 -left-3 w-0.5 rounded-full bg-accent" />;
}

function isActive(item: Item, pathname: string) {
  return pathname === item.href || (!!item.prefix && pathname.startsWith(`${item.href}/`));
}

/** Dropdown under Competitors: every competitor in the open campaign, with its logo. */
function CompetitorList({ campaignId, pathname, onNavigate }: { campaignId: string; pathname: string; onNavigate?: () => void }) {
  const { data, isLoading } = useCompetitors(campaignId);
  const selected = useSearchParams().get("c");
  const base = `/c/${campaignId}/competitors`;
  const onTabs = pathname === base;
  const list = data ?? [];
  if (isLoading) return <p className="flex h-9 items-center pl-[42px] text-small text-ink-3">{n.competitorsLoading}</p>;
  if (list.length === 0) return <p className="flex h-9 items-center pl-[42px] text-small text-ink-3">{n.competitorsEmpty}</p>;
  return (
    <ul className="flex flex-col gap-0.5 pl-8">
      {list.map((c, i) => {
        const active = onTabs && (selected ? selected === c.domain : i === 0);
        return (
          <li key={c.domain}>
            <Link
              href={`${base}?c=${encodeURIComponent(c.domain)}`}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(ROW, "h-9", active ? ROW_ACTIVE : ROW_IDLE)}
            >
              <CompanyLogo domain={c.domain} name={c.name} size={20} />
              <span className="truncate">{c.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NavRow({ item, pathname, campaignId, onNavigate }: { item: Item; pathname: string; campaignId?: string; onNavigate?: () => void }) {
  const { label, icon: Icon, href } = item;
  const active = isActive(item, pathname);
  // With the dropdown open, the competitor row underneath carries the highlight.
  const parent = !!item.expand && !!campaignId;
  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(ROW, active && !parent ? ROW_ACTIVE : active ? "text-ink hover:bg-panel-2" : ROW_IDLE)}
    >
      {active && !parent && <ActiveBar />}
      <Icon aria-hidden className={cn(ICON, active ? "text-accent" : "text-ink-3 group-hover:text-ink-2")} />
      <span className="truncate">{label}</span>
    </Link>
  );
  if (!item.expand || !campaignId) return link;
  return <ExpandRow link={link} label={label} campaignId={campaignId} pathname={pathname} onNavigate={onNavigate} />;
}

function ExpandRow({
  link,
  label,
  campaignId,
  pathname,
  onNavigate,
}: {
  link: React.ReactNode;
  label: string;
  campaignId: string;
  pathname: string;
  onNavigate?: () => void;
}) {
  // Open on the competitors screen, folded elsewhere so the sidebar stays short.
  const onCompetitors = pathname.startsWith(`/c/${campaignId}/competitors`);
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? onCompetitors;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-0.5">
        <div className="min-w-0 flex-1">{link}</div>
        <button
          type="button"
          onClick={() => setToggled(!open)}
          aria-expanded={open}
          aria-label={open ? n.hideCompetitors(label) : n.showCompetitors(label)}
          className="flex size-10 shrink-0 items-center justify-center rounded-box text-ink-3 transition-colors hover:bg-panel-2 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          <ChevronRight aria-hidden className={cn("size-4 transition-transform duration-150", open && "rotate-90")} />
        </button>
      </div>
      {open && <CompetitorList campaignId={campaignId} pathname={pathname} onNavigate={onNavigate} />}
    </div>
  );
}

/** The open campaign: its name and status as the section title, then its pages. */
function CampaignSection({ campaignId, pathname, onNavigate }: { campaignId?: string; pathname: string; onNavigate?: () => void }) {
  const campaign = useCampaign(campaignId).data;
  if (!campaignId) {
    return (
      <div className="flex flex-col gap-0.5">
        <p className={SECTION}>{n.campaign}</p>
        <p className="px-2.5 text-small text-ink-3">{n.noCampaignOpen}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-0.5" role="group" aria-label={n.campaignSection(campaign?.product_name ?? campaignId)}>
      <p className={SECTION}>{n.campaign}</p>
      <div className="flex min-w-0 items-center gap-2 px-2.5 pb-1.5" title={campaignId}>
        {campaign && <StatusDot tone={STATUS_TONE[campaign.status]} pulse={campaign.status === "running"} />}
        <span className="truncate text-small font-semibold text-ink">{campaign?.product_name ?? campaignId}</span>
        {campaign && <span className="ml-auto shrink-0 text-label text-ink-3">{copy.campaign.status[campaign.status]}</span>}
      </div>
      {campaignItems(campaignId).map((item) => (
        <NavRow key={item.href} item={item} pathname={pathname} campaignId={campaignId} onNavigate={onNavigate} />
      ))}
    </div>
  );
}

/** One recent campaign: name, start time and status, so runs of the same product can be told apart. */
function RecentCampaign({ id, onNavigate }: { id: string; onNavigate?: () => void }) {
  const campaign = useCampaign(id).data;
  if (!campaign) return null;
  const when = campaign.created_at ? timeFmt.format(new Date(campaign.created_at)) : id;
  return (
    <Link
      href={`/c/${id}`}
      onClick={onNavigate}
      title={`${campaign.product_name} · ${copy.campaign.status[campaign.status]} · ${id}`}
      className={cn(ROW, ROW_IDLE)}
    >
      <span className="grid size-5 shrink-0 place-items-center">
        <StatusDot tone={STATUS_TONE[campaign.status]} pulse={campaign.status === "running"} />
      </span>
      <span className="truncate">{campaign.product_name}</span>
      <span className="ml-auto shrink-0 font-mono text-micro text-ink-3">{when}</span>
    </Link>
  );
}

function NavContent({
  pathname,
  campaignId,
  recentIds = [],
  onNavigate,
}: {
  pathname: string;
  campaignId?: string;
  recentIds?: string[];
  onNavigate?: () => void;
}) {
  const mod = useModKey();
  const recent = recentIds.filter((id) => id !== campaignId).slice(0, RECENT_MAX);
  const home: Item = { label: n.home, icon: Home, href: "/" };
  const onNew = pathname === "/new";
  return (
    <>
      <Link href="/" onClick={onNavigate} className="flex h-10 items-center rounded-box px-2.5" aria-label={n.home}>
        <Logo />
      </Link>

      <Link
        href="/new"
        onClick={onNavigate}
        aria-current={onNew ? "page" : undefined}
        className={cn(buttonVariants({ variant: "primary", size: "md" }), "mt-4 w-full justify-start gap-2.5 px-2.5")}
      >
        <Plus aria-hidden className="size-4" />
        {n.newCampaign}
      </Link>

      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          openPalette();
        }}
        className="mt-2 flex h-9 items-center gap-3 rounded-box border border-rule-soft bg-paper pr-2 pl-2.5 text-left text-small text-ink-3 transition-colors hover:border-rule hover:text-ink-2 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Search aria-hidden className="size-4" />
        <span className="flex-1">{copy.shell.search}</span>
        <span className="flex gap-1" aria-label={n.shortcut(mod)}>
          <Kbd>{mod}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>

      <nav aria-label={n.main} className="mt-5 flex flex-col gap-6">
        <NavRow item={home} pathname={pathname} onNavigate={onNavigate} />
        <CampaignSection campaignId={campaignId} pathname={pathname} onNavigate={onNavigate} />
        {recent.length > 0 && (
          <div className="flex flex-col gap-0.5">
            <p className={SECTION}>{n.recentCampaigns}</p>
            {recent.map((id) => (
              <RecentCampaign key={id} id={id} onNavigate={onNavigate} />
            ))}
          </div>
        )}
        <div className="flex flex-col gap-0.5">
          <p className={SECTION}>{n.billing}</p>
          {BILLING.map((item) => (
            <NavRow key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} />
          ))}
        </div>
      </nav>

      <div className="mt-auto px-2.5 pt-4">
        <Tip content={copy.shell.apiModeTooltip} side="right">
          <span className="inline-flex items-center gap-2 font-mono text-micro text-ink-2">
            <StatusDot tone={API_MODE === "live" ? "good" : "warn"} />
            {copy.shell.apiMode[API_MODE]}
          </span>
        </Tip>
      </div>
    </>
  );
}
