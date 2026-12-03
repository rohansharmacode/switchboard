import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";

/** Shown whenever data on screen is mock or stored, not live. */
export function ReplayBadge({ className }: { className?: string }) {
  return (
    <Badge variant="warn" className={cn(className)} title="Recorded data, not a live run">
      <span aria-hidden className="size-2 rounded-full bg-warn" />
      Replay
    </Badge>
  );
}
