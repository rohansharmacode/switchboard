import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/components/ui/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-sans text-label font-medium leading-none whitespace-nowrap",
  {
    variants: {
      variant: {
        outline: "border-rule-soft bg-paper text-ink",
        solid: "border-accent-fill bg-accent-fill text-accent-ink",
        accent: "border-accent/20 bg-[#dbeafe] text-accent",
        good: "border-good/20 bg-[#dcfce7] text-good",
        bad: "border-bad/20 bg-[#fee2e2] text-bad",
        warn: "border-warn/25 bg-warn-bg text-warn",
        creem: "border-creem/20 bg-[#ffedd5] text-creem",
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
