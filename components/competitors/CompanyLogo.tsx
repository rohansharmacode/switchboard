"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { initialsOf } from "@/components/competitors/meta";
import { BRAND_ICONS } from "@/components/competitors/brandIcons";

const SIZE = { xs: 15, sm: 18, md: 24, lg: 36 } as const;
export type LogoSize = keyof typeof SIZE | number;

function hostOf(domain: string) {
  return domain
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#]/)[0];
}

/** Placeholder domains have no real logo, so they go straight to the monogram. */
function isPlaceholder(host: string) {
  return !host || host === "example.com" || host.endsWith(".example.com") || !host.includes(".");
}

/**
 * Company logo on a white tile: a bundled brand mark when we have one, else the
 * site icon through our own /api/logo proxy, else the initials monogram.
 */
export function CompanyLogo({
  domain,
  name,
  size = "md",
  className,
}: {
  domain: string;
  name: string;
  size?: LogoSize;
  className?: string;
}) {
  const host = hostOf(domain);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const px = typeof size === "number" ? size : SIZE[size];
  const brand = BRAND_ICONS[host];
  const remote = !brand && !isPlaceholder(host) && failedFor !== host;
  const tile = brand || remote;
  return (
    <span
      aria-hidden
      style={{ width: px, height: px, fontSize: Math.max(9, Math.round(px * 0.36)) }}
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-[var(--radius)] border font-mono font-semibold",
        tile ? "border-line bg-white" : "border-line bg-panel-2 text-ink-2",
        className,
      )}
    >
      {brand ? (
        <svg viewBox="0 0 24 24" width="62%" height="62%" fill={`#${brand.hex}`}>
          <path d={brand.path} />
        </svg>
      ) : remote ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small proxied icon needs no optimisation
        <img
          src={`/api/logo?domain=${encodeURIComponent(host)}`}
          alt=""
          width={px}
          height={px}
          loading="lazy"
          onError={() => setFailedFor(host)}
          className="size-full object-contain p-[14%]"
        />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
