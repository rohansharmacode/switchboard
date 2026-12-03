"use client";

import Link from "next/link";
import { useWallet } from "@/lib/api/queries";
import { copy } from "@/lib/copy";
import { Breadcrumb } from "./Breadcrumb";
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
    <header className="border-b border-rule-soft">
      <div className="mx-auto flex h-20 max-w-[1360px] items-center gap-6 px-8">
        <Link href="/" className="text-lead font-semibold tracking-[-0.02em] text-ink lg:hidden">
          {copy.shell.productName}
        </Link>
        <Breadcrumb />
        <nav className="flex items-center gap-4 text-small lg:hidden">
          <Link href="/" className="text-ink-2 hover:text-ink">
            {copy.shell.newCampaign}
          </Link>
          <Link href="/wallet" className="text-ink-2 hover:text-ink">
            {copy.shell.wallet}
          </Link>
        </nav>
        <div className="ml-auto flex items-center">
          {replay && (
            <div className="flex items-center pr-4">
              <ReplayBadge />
            </div>
          )}
          <WalletBadge balance={live} low={lowBalance} unavailable={wallet.isError && live === undefined} />
        </div>
      </div>
    </header>
  );
}
