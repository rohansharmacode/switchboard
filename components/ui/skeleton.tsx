import * as React from "react";
import { cn } from "@/components/ui/cn";

/** Shimmer placeholder. Reduced motion stops the sweep and keeps the fill. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden className={cn("shimmer rounded-chip", className)} {...props} />;
}

export { Skeleton };
