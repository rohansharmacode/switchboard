import { StartForm } from "@/components/start/StartForm";
import { copy } from "@/lib/copy";

export default function Home() {
  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-10 pt-6">
      <h1 className="text-hero font-semibold tracking-tight text-ink">{copy.start.headline}</h1>
      <StartForm />
    </div>
  );
}
