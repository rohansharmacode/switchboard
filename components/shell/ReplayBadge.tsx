"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tooltip";
import { copy } from "@/lib/copy";
import { useDemoMode } from "@/lib/api/useMode";

/** Shown whenever data on screen is mock or stored, not live. */
export function ReplayBadge({ className }: { className?: string }) {
  const demo = useDemoMode();
  if (demo) return null;
  return (
    <Tip content={copy.shell.replayTooltip} side="bottom">
      <Badge variant="warn" className={cn("font-mono text-micro tracking-[0.06em]", className)}>
        <span aria-hidden className="size-1.5 rounded-full bg-warn" />
        {copy.shell.replayBadge}
      </Badge>
    </Tip>
  );
}
