import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/components/ui/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 font-sans text-label font-bold uppercase leading-none tracking-[0.04em] whitespace-nowrap",
  {
    variants: {
      variant: {
        outline: "border-rule text-ink",
        solid: "border-accent-fill bg-accent-fill text-accent-ink",
        accent: "border-accent/50 bg-accent/15 text-accent",
        good: "border-good/50 bg-good/15 text-good",
        bad: "border-bad/50 bg-bad/15 text-bad",
        warn: "border-warn/50 bg-warn-bg text-warn",
        creem: "border-creem/50 bg-creem/15 text-creem",
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
