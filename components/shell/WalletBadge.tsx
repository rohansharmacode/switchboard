import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/cn";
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

export function WalletBadge({ balance, low = false, unavailable = false, href = "/wallet", className }: WalletBadgeProps) {
  return (
    <Link
      href={href}
      className={cn(
        "glass flex h-14 items-center gap-3 rounded-panel px-5 hover:bg-white/[0.04]",
        low && "bg-warn-bg ring-1 ring-warn/50",
        className,
      )}
      aria-label={balance === undefined ? copy.shell.creditsLoading : copy.shell.creditsAria(nf.format(balance))}
    >
      <span className="label">{copy.shell.creditsLabel}</span>
      {balance === undefined && unavailable ? (
        <span className="num text-lead font-semibold text-ink-3">-</span>
      ) : balance === undefined ? (
        <Skeleton className="h-7 w-16" />
      ) : (
        <span className={cn("num text-lead font-bold", low ? "text-warn" : "text-ink")}>{nf.format(balance)}</span>
      )}
    </Link>
  );
}
