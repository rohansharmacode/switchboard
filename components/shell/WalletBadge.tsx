import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/cn";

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
        "flex h-full items-center gap-3 border-l border-rule px-5 hover:bg-paper-2",
        low && "bg-warn-bg",
        className,
      )}
      aria-label={balance === undefined ? "Credits loading" : `${nf.format(balance)} credits. Open wallet`}
    >
      <span className="label">Credits</span>
      {balance === undefined && unavailable ? (
        <span className="num text-lead font-semibold text-ink-3">-</span>
      ) : balance === undefined ? (
        <Skeleton className="h-7 w-16" />
      ) : (
        <span className={cn("num text-lead font-semibold", low ? "text-warn" : "text-ink")}>{nf.format(balance)}</span>
      )}
    </Link>
  );
}
