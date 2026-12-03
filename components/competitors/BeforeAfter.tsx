import { ArrowRight, ExternalLink } from "lucide-react";
import type { Trigger } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";
import { formatDate, TRIGGER_LABEL } from "./format";

function Side({
  label,
  quote,
  acquiredAt,
  href,
  changed,
}: {
  label: string;
  quote: string;
  acquiredAt: string;
  href: string;
  changed?: boolean;
}) {
  return (
    <figure className={cn("flex flex-col gap-4 p-6", changed && "border-t-4 border-bad bg-bad/[0.06]")}>
      <span className={cn("label", changed && "text-bad")}>{label}</span>
      <blockquote className="flex-1 text-lead leading-snug">&ldquo;{quote}&rdquo;</blockquote>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-3 border-t border-rule-soft pt-3">
        <span className="flex items-baseline gap-2">
          <span className="label">{copy.competitors.captured}</span>
          <time dateTime={acquiredAt} className="font-serif text-lead">
            {formatDate(acquiredAt)}
          </time>
        </span>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-small text-accent underline-offset-4 hover:underline"
        >
          {copy.competitors.viewSnapshot}
          <ExternalLink className="size-4" />
        </a>
      </figcaption>
    </figure>
  );
}

export function BeforeAfter({ trigger }: { trigger: Trigger }) {
  return (
    <div className="glass-inner overflow-hidden">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-rule-soft px-6 py-4">
        <span className="label">{TRIGGER_LABEL[trigger.type]}</span>
        <span className="text-lead font-semibold">{trigger.magnitude_text}</span>
        <a
          href={trigger.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto inline-flex items-center gap-1.5 text-small text-accent underline-offset-4 hover:underline"
        >
          {copy.competitors.sourcePage}
          <ExternalLink className="size-4" />
        </a>
      </div>
      <div className="relative grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-rule-soft">
        <Side
          label={copy.competitors.before}
          quote={trigger.before_quote}
          acquiredAt={trigger.before_acquired_at}
          href={trigger.before_snapshot_url ?? trigger.source_url}
        />
        <Side
          label={copy.competitors.after}
          quote={trigger.after_quote}
          acquiredAt={trigger.after_acquired_at}
          href={trigger.after_snapshot_url ?? trigger.source_url}
          changed
        />
        <span
          aria-hidden
          className="absolute top-1/2 left-1/2 hidden size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-rule-soft bg-paper text-ink-2 md:grid"
        >
          <ArrowRight className="size-5" />
        </span>
      </div>
    </div>
  );
}
