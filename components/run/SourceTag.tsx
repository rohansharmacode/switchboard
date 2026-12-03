import type { Source } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { SOURCE_BG, SOURCE_LABEL, SOURCE_TEXT } from "./source";

export function SourceTag({ source, className }: { source: Source; className?: string }) {
  return (
    <span className={cn("label inline-flex w-fit items-center gap-1.5 rounded-full border border-rule-soft bg-paper px-2.5 py-0.5", SOURCE_TEXT[source], className)}>
      <span aria-hidden className={cn("size-2 rounded-full", SOURCE_BG[source])} />
      {SOURCE_LABEL[source]}
    </span>
  );
}
