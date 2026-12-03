"use client";

import Link from "next/link";
import { Coins } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tooltip";
import { useTickUp } from "@/components/ui/use-tick-up";
import { copy } from "@/lib/copy";

const nf = new Intl.NumberFormat("en-US");

type WalletBadgeProps = {
  /** Credits from GET /wallet. Undefined while loading. */
  balance?: number;
  /** Highlight in amber when the balance is low. */
  low?: boolean;
  /** The wallet query failed. Show a dash instead of a skeleton. */
  unavailable?: boolean;
  href?: string;
  className?: string;
};

function Balance({ value, low }: { value: number; low: boolean }) {
  const shown = useTickUp(value);
  return (
    <span className={cn("num font-mono text-body font-semibold tracking-[-0.02em]", low ? "text-warn" : "text-ink")}>
      {nf.format(shown)}
    </span>
  );
}

export function WalletBadge({ balance, low = false, unavailable = false, href = "/wallet", className }: WalletBadgeProps) {
  return (
    <Tip content={copy.shell.creditsTooltip} side="bottom" focusable={false}>
      <Link
        href={href}
        className={cn(
          "flex h-10 items-center gap-2.5 rounded-box border border-rule-soft bg-paper pr-3.5 pl-2.5 transition-colors hover:border-rule hover:bg-paper-3",
          low && "border-warn/40 bg-warn-bg hover:bg-warn-bg",
          className,
        )}
        aria-label={balance === undefined ? copy.shell.creditsLoading : copy.shell.creditsAria(nf.format(balance))}
      >
        <span aria-hidden className="grid size-6 place-items-center rounded-chip bg-creem-bg text-creem">
          <Coins className="size-3.5" />
        </span>
        <span className="mono-label hidden sm:inline">{copy.shell.creditsLabel}</span>
        {balance === undefined && unavailable ? (
          <span className="num font-mono text-body font-semibold text-ink-3">-</span>
        ) : balance === undefined ? (
          <Skeleton className="h-5 w-14" />
        ) : (
          <Balance value={balance} low={low} />
        )}
      </Link>
    </Tip>
  );
}
