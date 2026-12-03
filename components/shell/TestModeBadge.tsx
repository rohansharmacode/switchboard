import { Badge } from "@/components/ui/badge";

/** Shown on every CREEM checkout while CREEM runs in test mode. */
export function TestModeBadge({ className }: { className?: string }) {
  return (
    <Badge variant="creem" className={className} title="CREEM test mode: no real money moves">
      Test mode
    </Badge>
  );
}
