import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

type SectionHeaderProps = {
  /** Short mono label, rendered uppercase. */
  label: string;
  /** Optional count shown in a hairline chip next to the label. */
  count?: number;
  /** Right side slot: hints, tooltips, actions. */
  aside?: ReactNode;
  as?: "h2" | "h3";
  className?: string;
  id?: string;
};

/** Hairline section head: mono label, count chip, rule to the right edge. */
export function SectionHeader({ label, count, aside, as: H = "h2", className, id }: SectionHeaderProps) {
  return (
    <div className={cn("flex h-8 items-center gap-3", className)}>
      <H id={id} className="mono-label shrink-0 text-ink-2">
        {label}
      </H>
      {count !== undefined && (
        <span className="num rounded-chip border border-rule-soft bg-paper px-1.5 font-mono text-micro leading-5 text-ink-2">
          {count}
        </span>
      )}
      <span aria-hidden className="h-px flex-1 bg-rule-soft" />
      {aside}
    </div>
  );
}
