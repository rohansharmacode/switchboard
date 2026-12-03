import * as React from "react";
import { cn } from "@/components/ui/cn";

/** Shimmer placeholder built from theme variables. Reduced motion stops the sweep and keeps the fill. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn(
        "rounded-chip bg-paper-2 bg-[linear-gradient(90deg,var(--paper-2)_0%,var(--rule-soft)_45%,var(--paper-2)_90%)] bg-[length:200%_100%] animate-shimmer motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
