"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { initialsOf } from "@/components/competitors/meta";

const SIZE = { sm: 24, md: 32, lg: 48 } as const;

function hostOf(domain: string) {
  return domain.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
}

/** Company favicon from Google s2 in a square on the one radius. Shows initials when the image fails. */
export function CompanyLogo({
  domain,
  name,
  size = "md",
  className,
}: {
  domain: string;
  name: string;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const host = hostOf(domain);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const px = SIZE[size];
  return (
    <span
      aria-hidden
      style={{ width: px, height: px }}
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-[var(--radius)] border border-line bg-panel-2 font-mono font-semibold text-ink-2",
        size === "sm" ? "text-[0.625rem]" : size === "md" ? "text-micro" : "text-small",
        className,
      )}
    >
      {failedFor === host || !host ? (
        initialsOf(name)
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a 64px remote favicon needs no optimisation
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
          alt=""
          width={px}
          height={px}
          loading="lazy"
          onError={() => setFailedFor(host)}
          className="size-full bg-white object-contain p-[14%]"
        />
      )}
    </span>
  );
}
