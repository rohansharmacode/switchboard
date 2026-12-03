import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tooltip";
import { copy } from "@/lib/copy";

/** Shown on every CREEM checkout while CREEM runs in test mode. */
export function TestModeBadge({ className }: { className?: string }) {
  return (
    <Tip content={copy.shell.testModeTooltip} side="bottom">
      <Badge variant="creem" className={cn("font-mono text-micro tracking-[0.06em]", className)}>
        <span aria-hidden className="size-1.5 rounded-full bg-creem" />
        {copy.shell.testModeBadge}
      </Badge>
    </Tip>
  );
}
