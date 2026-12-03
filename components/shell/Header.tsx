import Link from "next/link";
import { Breadcrumb } from "./Breadcrumb";
import { ReplayBadge } from "./ReplayBadge";
import { WalletBadge } from "./WalletBadge";

type HeaderProps = {
  balance?: number;
  lowBalance?: boolean;
  replay?: boolean;
};

export function Header({ balance, lowBalance, replay = false }: HeaderProps) {
  return (
    <header className="pt-4">
      <div className="mx-auto flex h-20 max-w-[1360px] items-center gap-6 px-8">
        <Link href="/" className="text-small font-bold tracking-[0.18em] text-ink uppercase lg:hidden">
          Switchboard
        </Link>
        <Breadcrumb />
        <nav className="flex items-center gap-4 text-small lg:hidden">
          <Link href="/" className="text-ink-2 hover:text-ink">
            New campaign
          </Link>
          <Link href="/wallet" className="text-ink-2 hover:text-ink">
            Wallet
          </Link>
        </nav>
        <div className="ml-auto flex items-center">
          {replay && (
            <div className="flex items-center pr-4">
              <ReplayBadge />
            </div>
          )}
          <WalletBadge balance={balance} low={lowBalance} />
        </div>
      </div>
    </header>
  );
}
