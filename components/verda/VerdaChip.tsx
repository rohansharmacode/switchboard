"use client";

import { Cpu } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tooltip";
import { copy } from "@/lib/copy";

const v = copy.verda;

/** Compact shell chip naming the LLM and where it runs. Full label on wide screens, short label below. */
export function VerdaChip({ className }: { className?: string }) {
  return (
    <Tip content={v.chipTooltip} focusable={false}>
      <span
        tabIndex={0}
        role="note"
        aria-label={v.label}
        data-testid="verda-chip"
        className={cn(
          "inline-flex h-9 min-w-0 items-center gap-2 rounded-chip border border-rule-soft bg-paper px-2.5 text-label font-medium text-ink-2",
          className,
        )}
      >
        <Cpu aria-hidden className="size-4 shrink-0 text-accent" />
        <span aria-hidden className="hidden truncate xl:inline">
          {v.label}
        </span>
        <span aria-hidden className="xl:hidden">
          {v.chipShort}
        </span>
      </span>
    </Tip>
  );
}
