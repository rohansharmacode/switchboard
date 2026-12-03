"use client";

import Link from "next/link";
import { CirclePlay, RotateCcw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tip } from "@/components/ui/tooltip";
import { useDemoMode } from "@/lib/api/useMode";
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
  const demo = useDemoMode();
  return (
    <header className="sticky top-0 z-30 border-b border-rule-soft bg-paper/85 backdrop-blur-md lg:rounded-t-large">
      <div className="mx-auto flex h-[var(--header-h)] max-w-[var(--content-max)] items-center gap-4 px-6 lg:px-8">
        <MobileNav />
        <Link href="/" aria-label={copy.shell.productName} className="hidden sm:block lg:hidden">
          <LogoMark size={21} />
        </Link>
        <Breadcrumb />
        <div className="ml-auto flex items-center gap-3">
          {demo ? <DemoControls /> : <DemoStart />}
          {replay && !demo && <ReplayBadge />}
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

/* Plain links, not next/link: the API mode is chosen on page load, so switching needs a full load. */
const s = copy.shell;

function DemoControls() {
  return (
    <span className="flex items-center gap-2">
      <Tip content={s.demoTooltip} side="bottom">
        <Badge variant="warn" className="text-micro">
          <span aria-hidden className="size-1.5 rounded-full bg-warn" />
          {s.demoBadge}
        </Badge>
      </Tip>
      {/* Plain links: a full load clears the in-browser demo and switches the API mode. */}
      <a
        href="/new?demo=1&preset=creem"
        className="inline-flex h-9 items-center gap-2 rounded-box border border-rule-soft bg-paper px-3 text-small text-ink-2 hover:border-rule hover:text-ink"
      >
        <RotateCcw aria-hidden className="size-4 text-accent" />
        {s.demoReset}
      </a>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full load switches the API mode */}
      <a href="/?demo=0" className="text-small text-ink-3 hover:text-ink">
        {s.demoExit}
      </a>
    </span>
  );
}

function DemoStart() {
  return (
    <Tip content={s.demoStartTooltip} side="bottom">
      <a
        href="/new?demo=1&preset=creem"
        className="hidden h-9 items-center gap-2 rounded-box border border-rule-soft bg-paper px-3 text-small text-ink-2 hover:border-rule hover:text-ink sm:inline-flex"
      >
        <CirclePlay aria-hidden className="size-4 text-accent" />
        {s.demoStart}
      </a>
    </Tip>
  );
}
