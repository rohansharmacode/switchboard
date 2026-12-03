import { HowItWorks } from "@/components/start/HowItWorks";
import { StartForm } from "@/components/start/StartForm";
import { copy } from "@/lib/copy";

export default function Home() {
  return (
    <div className="flex flex-col gap-14 pb-6">
      <section className="relative -mx-6 -mt-8 px-6 pt-14 lg:-mx-8 lg:px-8">
        <div aria-hidden className="bg-line-grid mask-fade-b pointer-events-none absolute inset-x-0 top-0 h-[520px]" />
        <div className="relative mx-auto flex max-w-[1040px] flex-col gap-10">
          <div className="flex flex-col gap-5">
            <h1 className="max-w-[18ch] text-hero font-semibold text-balance text-ink">{copy.start.headline}</h1>
            <p className="max-w-[62ch] text-lead text-ink-2">{copy.shell.pitch}</p>
          </div>
          <StartForm />
        </div>
      </section>
      <div className="mx-auto w-full max-w-[1040px]">
        <HowItWorks />
      </div>
    </div>
  );
}
