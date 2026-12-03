import { SourceTag } from "@/components/run/SourceTag";
import { SectionHeader } from "@/components/ui/section-header";
import { copy } from "@/lib/copy";

/** Four steps the run takes, in order. Numbered because they are a sequence. */
export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="flex flex-col gap-4">
      <SectionHeader id="how-title" label={copy.start.howTitle} />
      <ol className="glass grid grid-cols-1 divide-y divide-rule-faint sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {copy.start.how.map((step, i) => (
          <li key={step.title} className="flex flex-col gap-3 p-5 max-lg:sm:[&:nth-child(n+3)]:border-t">
            <div className="flex items-center justify-between">
              <span className="font-mono text-label text-ink-3">{String(i + 1).padStart(2, "0")}</span>
              <SourceTag source={step.source} />
            </div>
            <h3 className="text-body font-semibold">{step.title}</h3>
            <p className="text-small text-ink-2">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
