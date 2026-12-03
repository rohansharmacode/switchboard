import type { ComponentProps } from "react";
import { cn } from "@/components/ui/cn";

/** Keyboard hint chip, for example ⌘ K. */
export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return <kbd className={cn("kbd", className)} {...props} />;
}
