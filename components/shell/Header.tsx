"use client";

import Link from "next/link";
import { useWallet } from "@/lib/api/queries";
import { ReplayBadge } from "./ReplayBadge";
import { WalletBadge } from "./WalletBadge";

type HeaderProps = {
  balance?: number;
  lowBalance?: boolean;
  replay?: boolean;
};

export function Header({ balance, lowBalance, replay = false }: HeaderProps) {
  const wallet = useWallet();
  const live = balance ?? wallet.data?.balance;
  return (
    <header className="h-16 border-b border-rule bg-paper">
      <div className="mx-auto flex h-full max-w-[1360px] items-stretch px-8">
        <Link href="/" className="flex items-center gap-3 pr-8">
          <span aria-hidden className="grid grid-cols-2 gap-[3px]">
            <span className="size-2 bg-ink" />
            <span className="size-2 bg-accent" />
            <span className="size-2 bg-accent" />
            <span className="size-2 bg-ink" />
          </span>
          <span className="text-lead font-semibold tracking-tight">Switchboard</span>
        </Link>
        <nav className="flex items-stretch border-l border-rule-soft text-small">
          <Link href="/" className="flex items-center px-4 text-ink-2 hover:text-ink">
            New campaign
          </Link>
          <Link href="/wallet" className="flex items-center px-4 text-ink-2 hover:text-ink">
            Wallet
          </Link>
        </nav>
        <div className="ml-auto flex items-stretch">
          {replay && (
            <div className="flex items-center pr-5">
              <ReplayBadge />
            </div>
          )}
          <WalletBadge balance={live} low={lowBalance} unavailable={wallet.isError && live === undefined} />
        </div>
      </div>
    </header>
  );
}
