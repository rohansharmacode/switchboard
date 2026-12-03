import { Check, X } from "lucide-react";
import type { Draft } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

type CheckKey = keyof Draft["checks"];
export const CHECK_KEYS: CheckKey[] = ["opt_out_link", "evidence_linked", "not_on_dnc_list"];

/** One row per compliance check, with what it means. Values come from the draft. */
export function ComplianceChecklist({ checks }: { checks: Draft["checks"] }) {
  const c = copy.outreach;
  return (
    <ul aria-label={c.checks.title} className="flex flex-col divide-y divide-rule-faint rounded-card border border-rule-soft bg-paper">
      {CHECK_KEYS.map((k) => {
        const ok = checks[k];
        return (
          <li key={k} title={c.checkHelp[k]} className="flex items-center gap-3 px-3 py-2">
            <span
              aria-hidden
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full",
                ok ? "bg-good-bg text-good" : "bg-bad-bg text-bad",
              )}
            >
              {ok ? <Check className="size-3.5" strokeWidth={3} /> : <X className="size-3.5" strokeWidth={3} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-small font-semibold">{c.tickLabels[k]}</p>
            </div>
            <span className={cn("font-mono text-label font-medium", ok ? "text-good" : "text-bad")}>
              {ok ? c.tickPass : c.tickFail}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Three dots and a count, for the queue list. */
export function CheckSummary({ checks }: { checks: Draft["checks"] }) {
  const passed = CHECK_KEYS.filter((k) => checks[k]).length;
  const all = passed === CHECK_KEYS.length;
  return (
    <span className="inline-flex items-center gap-1.5">
      {CHECK_KEYS.map((k) => (
        <span key={k} aria-hidden className={cn("size-1.5 rounded-full", checks[k] ? "bg-good" : "bg-bad")} />
      ))}
      <span className={cn("num font-mono text-label", all ? "text-ink-3" : "text-bad")}>
        {copy.outreach.checksPassed(passed, CHECK_KEYS.length)}
      </span>
    </span>
  );
}

/** Three square dots, one per check, for the dense queue. The count is read out to screen readers. */
export function CheckDots({ checks }: { checks: Draft["checks"] }) {
  const passed = CHECK_KEYS.filter((k) => checks[k]).length;
  return (
    <span className="inline-flex items-center gap-1" title={copy.outreach.checksPassed(passed, CHECK_KEYS.length)}>
      {CHECK_KEYS.map((k) => (
        <span key={k} aria-hidden className={cn("size-2", checks[k] ? "bg-good" : "bg-bad")} />
      ))}
      <span className="sr-only">{copy.outreach.checksPassed(passed, CHECK_KEYS.length)}</span>
    </span>
  );
}
