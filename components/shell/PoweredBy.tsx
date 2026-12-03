import { copy } from "@/lib/copy";
import { LogoMark } from "./Logo";

export function PoweredBy() {
  return (
    <footer className="border-t border-rule-soft">
      <div className="mx-auto flex h-14 max-w-[var(--content-max)] items-center gap-3 px-6 lg:px-8">
        <LogoMark size={16} />
        <p className="font-mono text-micro tracking-[0.06em] text-ink-3 uppercase">{copy.shell.poweredBy}</p>
      </div>
    </footer>
  );
}
