"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";

const SCREEN: Record<string, string> = {
  competitors: "Competitors",
  prospects: "Prospects",
  outreach: "Outreach",
  pipeline: "Pipeline",
};

function screenName(pathname: string): string {
  if (pathname === "/") return "New campaign";
  if (pathname.startsWith("/wallet")) return "Wallet";
  if (pathname.startsWith("/dev")) return "Components";
  const m = /^\/c\/[^/]+(?:\/([^/]+))?/.exec(pathname);
  if (m) return m[1] ? (SCREEN[m[1]] ?? m[1]) : "Run";
  return "Switchboard";
}

/** "Pages / Screen" breadcrumb with the screen name below, as in the Vision UI navbar. */
export function Breadcrumb() {
  return (
    <Suspense fallback={<BreadcrumbView name="" />}>
      <BreadcrumbWithPath />
    </Suspense>
  );
}

function BreadcrumbWithPath() {
  return <BreadcrumbView name={screenName(usePathname() ?? "/")} />;
}

function BreadcrumbView({ name }: { name: string }) {
  return (
    <div className="flex flex-col justify-center gap-0.5">
      <p className="text-small text-ink-2">
        Pages <span aria-hidden>/</span> <span className="text-ink">{name}</span>
      </p>
      <p className="text-body font-bold text-ink">{name}</p>
    </div>
  );
}
