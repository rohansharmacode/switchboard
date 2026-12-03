import * as React from "react";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";

/** Shimmer placeholder on the one radius, mixed from ink so it reads on black and on white. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn(
        tk.radius,
        tk.sunken,
        "bg-[linear-gradient(90deg,transparent_0%,color-mix(in_oklab,var(--ink)_6%,transparent)_45%,transparent_90%)] bg-[length:200%_100%] animate-shimmer motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
