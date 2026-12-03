"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { useWallet } from "@/lib/api/queries";
import { copy } from "@/lib/copy";
import { Breadcrumb } from "./Breadcrumb";
import { openPalette } from "./CommandPalette";
import { LogoMark } from "./Logo";
import { MobileNav } from "./Sidenav";
import { ReplayBadge } from "./ReplayBadge";
import { ThemeToggle } from "./ThemeToggle";
import { VerdaChip } from "@/components/verda/VerdaChip";
import { WalletBadge } from "./WalletBadge";

type HeaderProps = {
  balance?: number;
  lowBalance?: boolean;
  /** Force the replay badge, for the component sheet. Campaign routes show it on their own. */
  replay?: boolean;
};

/** Sticky top bar: breadcrumb with campaign name, status and replay badge, then the wallet. */
export function Header({ balance, lowBalance, replay = false }: HeaderProps) {
  const wallet = useWallet();
  const live = balance ?? wallet.data?.balance;
  return (
    <header className="sticky top-0 z-30 border-b border-rule-soft bg-paper/85 backdrop-blur-md lg:rounded-t-large">
      <div className="mx-auto flex h-[var(--header-h)] max-w-[var(--content-max)] items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <MobileNav />
        <Link href="/" aria-label={copy.shell.productName} className="hidden sm:block lg:hidden">
          <LogoMark size={25} />
        </Link>
        <Breadcrumb />
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {replay && <ReplayBadge />}
          <VerdaChip className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={openPalette}
            aria-label={copy.palette.title}
            className="flex h-9 items-center gap-2 rounded-box border border-rule-soft bg-paper px-2.5 text-ink-3 hover:border-rule hover:text-ink-2 lg:hidden"
          >
            <Search aria-hidden className="size-4" />
            <Kbd>⌘K</Kbd>
          </button>
          <ThemeToggle />
          <WalletBadge balance={live} low={lowBalance} unavailable={wallet.isError && live === undefined} />
        </div>
      </div>
    </header>
  );
}
