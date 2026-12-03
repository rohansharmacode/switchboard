"use client";

import * as React from "react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";

function Tabs(props: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" {...props} />;
}

/** Segmented control: a sunken track with a raised active segment, all on the one radius. */
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn("inline-flex h-10 items-center gap-0.5 border p-1", tk.radius, tk.sunken, tk.line, className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "inline-flex h-full items-center gap-1.5 px-3 text-small font-medium whitespace-nowrap text-ink-2 transition-[color,background-color,box-shadow] duration-150 hover:text-ink",
        "data-[state=active]:bg-[var(--panel,var(--paper))] data-[state=active]:text-ink data-[state=active]:shadow-[0_0_0_1px_var(--line,var(--rule-soft)),inset_0_-2px_0_var(--accent)]",
        "disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4",
        "rounded-[calc(var(--radius,8px)-3px)]",
        tk.focus,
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
