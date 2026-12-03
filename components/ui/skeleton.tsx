import * as React from "react";
import { cn } from "@/components/ui/cn";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden className={cn("animate-pulse bg-paper-2", className)} {...props} />;
}

export { Skeleton };
