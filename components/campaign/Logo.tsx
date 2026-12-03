"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";

function initialsOf(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}

const SIZE = { sm: "size-6 text-[0.625rem]", md: "size-8 text-micro", lg: "size-10 text-label" } as const;

/**
 * Company logo: the site favicon in a square on the shared radius, with an
 * initials monogram when there is no domain or the image fails to load.
 */
export function Logo({
  name,
  domain,
  size = "md",
  className,
}: {
  name: string;
  domain?: string | null;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const host = domain?.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const box = cn(
    "grid shrink-0 place-items-center overflow-hidden rounded-box border border-rule-soft bg-paper-2",
    SIZE[size],
    className,
  );
  if (!host || failed) {
    return (
      <span aria-hidden className={cn(box, "font-mono font-semibold text-ink-2")}>
        {initialsOf(name)}
      </span>
    );
  }
  return (
    <span aria-hidden className={box}>
      {/* eslint-disable-next-line @next/next/no-img-element -- favicons are tiny and come from a third-party host */}
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
        alt=""
        width={64}
        height={64}
        loading="lazy"
        className="size-[70%] object-contain"
        onError={() => setFailed(true)}
      />
    </span>
  );
}
