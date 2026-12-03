import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/components/ui/cn";

/** Status pill. Every tone reads theme variables, so dark mode needs no extra classes. */
const badgeVariants = cva(
  "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 font-sans text-label font-medium leading-none whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        outline: "border-rule-soft bg-paper-2 text-ink-2",
        solid: "border-accent-fill bg-accent-fill text-accent-ink",
        accent: "border-accent-line bg-accent-soft text-accent",
        good: "border-good/25 bg-good-bg text-good",
        bad: "border-bad/25 bg-bad-bg text-bad",
        warn: "border-warn/25 bg-warn-bg text-warn",
        creem: "border-creem/25 bg-creem-bg text-creem",
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      data-variant={variant ?? "outline"}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
