import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

/*
  Switchboard mark. A patch panel cut down to its idea: two jacks per side,
  one live cable that leaves the top lane and lands in the bottom lane.
  The unused jacks stay as ghosts so the switch still reads at 16px.
  Geometry sits on a 24 unit grid; the same paths feed the favicon and OG image.
*/
export const LOGO_ACCENT = "#2563eb";
export const LOGO_CABLE = "M7 8H9.5C12 8 12 16 14.5 16H17";

type MarkProps = {
  size?: number;
  className?: string;
  /** Accessible name. Leave out when a visible wordmark sits next to the mark. */
  title?: string;
};

export function LogoMark({ size = 21, className, title }: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className={cn("shrink-0", className)}
    >
      <rect width="24" height="24" rx="6" fill="var(--accent, #2563eb)" />
      <circle cx="7" cy="16" r="1.75" fill="#fff" fillOpacity="0.4" />
      <circle cx="17" cy="8" r="1.75" fill="#fff" fillOpacity="0.4" />
      <path d={LOGO_CABLE} stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="7" cy="8" r="2.25" fill="#fff" />
      <circle cx="17" cy="16" r="2.25" fill="#fff" />
    </svg>
  );
}

/** Mark plus wordmark. The wordmark is real text in Geist so it stays crisp at any size. */
export function Logo({ className, size = 21 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span className="text-lead font-semibold tracking-[-0.03em] text-ink">{copy.shell.productName}</span>
    </span>
  );
}
