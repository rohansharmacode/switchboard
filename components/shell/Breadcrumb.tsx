"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/ui/status-dot";
import { useCampaign } from "@/lib/api/queries";
import type { Campaign } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { ReplayBadge } from "./ReplayBadge";
import { useDemoMode } from "@/lib/api/useMode";

const n = copy.shell.nav;
const SCREEN: Record<string, string> = {
  competitors: n.competitors,
  prospects: n.prospects,
  outreach: n.outreach,
};

function screenName(pathname: string): string {
  if (pathname === "/") return n.consoleHome;
  if (pathname === "/new") return n.newCampaign;
  if (pathname === "/pricing") return n.priceList;
  if (pathname.startsWith("/wallet")) return n.wallet;
  if (pathname.startsWith("/dev")) return "Components";
  const m = /^\/c\/[^/]+(?:\/([^/]+))?/.exec(pathname);
  if (m) return m[1] ? (SCREEN[m[1]] ?? m[1]) : n.run;
  return copy.shell.productName;
}

/** Path crumbs. On a campaign route it adds the campaign name, status and replay badge. */
export function Breadcrumb() {
  return (
    <Suspense fallback={<nav aria-label="Breadcrumb" className="min-w-0 flex-1" />}>
      <BreadcrumbWithPath />
    </Suspense>
  );
}

function Sep() {
  return <ChevronRight aria-hidden className="size-3.5 shrink-0 text-rule" />;
}

function BreadcrumbWithPath() {
  const pathname = usePathname() ?? "/";
  const campaignId = /^\/c\/([^/]+)/.exec(pathname)?.[1];
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-2 text-small">
      <Link href="/" className="hidden shrink-0 text-ink-3 hover:text-ink sm:inline">
        {copy.shell.crumbRoot}
      </Link>
      <span className="hidden sm:inline">
        <Sep />
      </span>
      {campaignId ? <CampaignCrumb id={campaignId} /> : null}
      <span className="truncate font-semibold text-ink" aria-current="page">
        {screenName(pathname)}
      </span>
    </nav>
  );
}

const STATUS_TONE: Record<Campaign["status"], "live" | "good" | "warn" | "bad" | "idle"> = {
  queued: "idle",
  running: "live",
  done: "good",
  failed: "bad",
  paused_payment: "warn",
};

function CampaignCrumb({ id }: { id: string }) {
  const campaign = useCampaign(id).data;
  const demo = useDemoMode();
  return (
    <>
      <Link href={`/c/${id}`} className="hidden min-w-0 items-center gap-2 text-ink-2 hover:text-ink sm:flex">
        <span className="truncate font-medium">{campaign?.product_name ?? id}</span>
      </Link>
      {campaign && (
        <Badge variant="outline" className="hidden gap-2 font-mono text-micro md:inline-flex">
          <StatusDot tone={STATUS_TONE[campaign.status]} pulse={campaign.status === "running"} />
          {copy.campaign.status[campaign.status]}
        </Badge>
      )}
      {campaign?.replay && !demo && <ReplayBadge className="hidden sm:inline-flex" />}
      <span className="hidden sm:inline">
        <Sep />
      </span>
    </>
  );
}
