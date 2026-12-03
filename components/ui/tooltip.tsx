"use client";

import type { ReactNode } from "react";
import { Tooltip as T } from "radix-ui";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";
import "./motion.css";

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

/** Raised tooltip on the one radius. Slides 4px in from its side over 120ms. */
export function Tip({ content, children, side = "top", focusable = true, className }: TipProps) {
  return (
    <T.Root delayDuration={150}>
      <T.Trigger asChild>
        {focusable ? (
          <span tabIndex={0} className={cn("cursor-help outline-offset-4", tk.radius, className)}>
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
          className={cn(
            "sb-tip z-[60] max-w-[300px] border px-2.5 py-1.5 text-label leading-snug font-medium text-ink shadow-[var(--shadow-pop)]",
            tk.radius,
            tk.sunken,
            tk.lineStrong,
          )}
        >
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
