import type { Source } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { SOURCE_ICON, SOURCE_LABEL, SOURCE_TEXT, SOURCE_TINT } from "./source";

/** Source pill: tint, icon and name in the source colour. */
export function SourceTag({ source, className }: { source: Source; className?: string }) {
  const Icon = SOURCE_ICON[source];
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit items-center gap-1.5 rounded-chip px-2 text-label font-medium",
        SOURCE_TINT[source],
        SOURCE_TEXT[source],
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {SOURCE_LABEL[source]}
    </span>
  );
}
