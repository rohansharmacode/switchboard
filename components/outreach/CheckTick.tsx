import { Check, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

export function CheckTick({ label, ok }: { label: string; ok: boolean }) {
  return (
    <li
      className={cn(
        "flex items-center gap-2 border px-3 py-2 text-small font-medium",
        ok ? "border-good text-good" : "border-bad text-bad",
      )}
    >
      {ok ? <Check aria-hidden className="size-4" /> : <X aria-hidden className="size-4" />}
      <span>{label}</span>
      <span className="sr-only">{ok ? copy.outreach.tickPass : copy.outreach.tickFail}</span>
    </li>
  );
}
