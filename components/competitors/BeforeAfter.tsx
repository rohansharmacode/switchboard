import { ArrowRight, ExternalLink } from "lucide-react";
import type { Trigger } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { formatDate, TRIGGER_LABEL } from "./format";

function Side({
  label,
  quote,
  acquiredAt,
  href,
  snapshotAvailable,
  changed,
}: {
  label: string;
  quote: string | null;
  acquiredAt: string | null;
  href: string;
  snapshotAvailable: boolean;
  changed?: boolean;
}) {
  return (
    <figure className={cn("flex flex-col gap-4 p-6", changed && "border-t-4 border-bad")}>
      <span className={cn("label", changed && "text-bad")}>{label}</span>
      <blockquote className="flex-1 text-lead leading-snug">{quote ? <>“{quote}”</> : "No quote available"}</blockquote>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-3 border-t border-rule-soft pt-3">
        <span className="flex items-baseline gap-2">
          <span className="label">Captured</span>
          <time dateTime={acquiredAt ?? undefined} className="font-serif text-lead">
            {acquiredAt ? formatDate(acquiredAt) : "Unknown"}
          </time>
        </span>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-small text-accent underline-offset-4 hover:underline"
        >
          {snapshotAvailable ? "View snapshot" : "Source page"}
          <ExternalLink className="size-4" />
        </a>
      </figcaption>
    </figure>
  );
}

export function BeforeAfter({ trigger }: { trigger: Trigger }) {
  return (
    <div className="border border-rule">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-rule px-6 py-3">
        <span className="label">{TRIGGER_LABEL[trigger.type]}</span>
        <span className="text-lead font-semibold">{trigger.magnitude_text}</span>
        <a
          href={trigger.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto inline-flex items-center gap-1.5 text-small text-accent underline-offset-4 hover:underline"
        >
          Source page
          <ExternalLink className="size-4" />
        </a>
      </div>
      <div className="relative grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-rule">
        <Side
          label="Before"
          quote={trigger.before_quote}
          acquiredAt={trigger.before_acquired_at}
          href={trigger.before_snapshot_url ?? trigger.source_url}
          snapshotAvailable={Boolean(trigger.before_snapshot_url)}
        />
        <Side
          label="After"
          quote={trigger.after_quote}
          acquiredAt={trigger.after_acquired_at}
          href={trigger.after_snapshot_url ?? trigger.source_url}
          snapshotAvailable={Boolean(trigger.after_snapshot_url)}
          changed
        />
        <span
          aria-hidden
          className="absolute top-1/2 left-1/2 hidden size-9 -translate-x-1/2 -translate-y-1/2 place-items-center border border-rule bg-paper md:grid"
        >
          <ArrowRight className="size-5" />
        </span>
      </div>
    </div>
  );
}
