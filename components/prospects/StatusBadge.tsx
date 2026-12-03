import { Badge } from "@/components/ui/badge";
import { copy } from "@/lib/copy";
import type { ProspectStatus } from "@/lib/api/types";

const VARIANT = {
  new: "outline",
  qualified: "good",
  unqualified: "outline",
  offered: "accent",
  won: "solid",
} as const;

export function StatusBadge({ status }: { status: ProspectStatus }) {
  return <Badge variant={VARIANT[status]}>{copy.prospects.statuses[status]}</Badge>;
}
