import { Badge } from "@/components/ui/badge";
import { copy } from "@/lib/copy";

/** Shown on every CREEM checkout while CREEM runs in test mode. */
export function TestModeBadge({ className }: { className?: string }) {
  return (
    <Badge variant="creem" className={className} title={copy.shell.testModeTitle}>
      {copy.shell.testModeLabel}
    </Badge>
  );
}
