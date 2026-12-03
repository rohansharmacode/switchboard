"use client";

import * as React from "react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/components/ui/cn";

function Tabs(props: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" {...props} />;
}

/** Segmented control: a sunken track with a raised active segment. */
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn("inline-flex h-10 items-center gap-0.5 rounded-box border border-rule-soft bg-paper-2 p-1", className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "inline-flex h-full items-center gap-1.5 rounded-chip px-3 text-small font-medium whitespace-nowrap text-ink-3 transition-colors",
        "hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent-line",
        "data-[state=active]:bg-paper data-[state=active]:text-ink data-[state=active]:shadow-[0_0_0_1px_var(--rule-soft)]",
        "disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("pt-5 focus-visible:outline-none", className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
