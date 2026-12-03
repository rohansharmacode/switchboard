"use client";

import type { ReactNode } from "react";
import { Tooltip as T } from "radix-ui";
import { cn } from "@/components/ui/cn";

export const TooltipProvider = T.Provider;

type TipProps = {
  /** What the number means and where it comes from. */
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  /** Wrap the child in a focusable span so keyboard users reach the tip. */
  focusable?: boolean;
  className?: string;
};

/** Dark hairline tooltip. Every metric carries one that names its source. */
export function Tip({ content, children, side = "top", focusable = true, className }: TipProps) {
  return (
    <T.Root delayDuration={150}>
      <T.Trigger asChild>
        {focusable ? (
          <span tabIndex={0} className={cn("cursor-help rounded-[4px] outline-offset-4", className)}>
            {children}
          </span>
        ) : (
          children
        )}
      </T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={8}
          collisionPadding={12}
          className="z-[60] max-w-[300px] rounded-box border border-ink bg-ink px-3 py-2 text-small leading-snug text-paper shadow-pop data-[state=delayed-open]:animate-in"
        >
          {content}
          <T.Arrow className="fill-ink" width={10} height={5} />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
