import { ShieldCheck } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

const v = copy.verda;

/** One line on where AI runs and what happens to prompts, with the Verda trust FAQ. */
export function VerdaPrivacy({ className }: { className?: string }) {
  return (
    <p
      data-testid="verda-privacy"
      className={cn("flex items-start gap-2.5 rounded-box border border-rule-soft px-4 py-3 text-small text-ink-2", className)}
    >
      <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
      <span>
        {v.privacy}{" "}
        <a
          href={v.privacyHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink underline decoration-accent underline-offset-4 hover:text-accent"
        >
          {v.privacyLink}
          <span className="sr-only"> {v.opensNewTab}</span>
        </a>
      </span>
    </p>
  );
}
