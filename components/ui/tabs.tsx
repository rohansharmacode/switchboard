"use client";

import * as React from "react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";

// The active value, so the trigger that holds it can draw the shared indicator.
const ActiveTab = React.createContext<{ value: string | undefined; group: string }>({ value: undefined, group: "" });

const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;

function Tabs({ value, defaultValue, onValueChange, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const [inner, setInner] = React.useState(defaultValue);
  const current = value ?? inner;
  const group = React.useId();
  return (
    <ActiveTab.Provider value={{ value: current, group }}>
      <TabsPrimitive.Root
        data-slot="tabs"
        value={value}
        defaultValue={defaultValue}
        onValueChange={(v) => {
          setInner(v);
          onValueChange?.(v);
        }}
        {...props}
      />
    </ActiveTab.Provider>
  );
}

/** Segmented control: a sunken track; the raised active segment slides between triggers. */
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn("relative inline-flex h-10 items-center gap-0.5 border p-1", tk.radius, tk.sunken, tk.line, className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, children, value, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const active = React.useContext(ActiveTab);
  const reduce = useReducedMotion();
  const on = active.value === value;
  return (
    <TabsPrimitive.Trigger
      value={value}
      className={cn(
        "relative inline-flex h-full items-center gap-1.5 px-3 text-small font-medium whitespace-nowrap text-ink-2 transition-colors duration-[120ms] hover:text-ink",
        "data-[state=active]:text-ink disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4",
        "rounded-[calc(var(--radius)-3px)]",
        tk.focus,
        className,
      )}
      {...props}
    >
      {on && (
        <motion.span
          aria-hidden
          layoutId={`tab-${active.group}`}
          transition={reduce ? { duration: 0 } : SPRING}
          className="absolute inset-0 rounded-[calc(var(--radius)-3px)] border border-line bg-panel"
        >
          <span className="absolute inset-x-2 -bottom-px h-0.5 bg-accent" />
        </motion.span>
      )}
      <span className="relative z-[1] inline-flex items-center gap-1.5">{children}</span>
    </TabsPrimitive.Trigger>
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("pt-5 focus-visible:outline-none", className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
