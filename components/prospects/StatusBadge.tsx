import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";
import type { ProspectStatus } from "@/lib/api/types";

const VARIANT = {
  new: "outline",
  qualified: "good",
  unqualified: "outline",
  offered: "accent",
  won: "solid",
} as const;

const DOT: Record<ProspectStatus, string> = {
  new: "bg-ink-3",
  qualified: "bg-good",
  unqualified: "bg-rule",
  offered: "bg-accent",
  won: "bg-accent-ink",
};

export function StatusBadge({ status }: { status: ProspectStatus }) {
  return (
    <Badge variant={VARIANT[status]} className={cn(status === "unqualified" && "text-ink-3")}>
      <span aria-hidden className={cn("size-1.5 rounded-full", DOT[status])} />
      {copy.prospects.statuses[status]}
    </Badge>
  );
}
