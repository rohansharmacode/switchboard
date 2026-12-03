import { Suspense } from "react";
import { StartForm } from "@/components/start/StartForm";
import { copy } from "@/lib/copy";

export default function NewCampaign() {
  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-5">
      <h1 className="text-title font-semibold">{copy.console.newTitle}</h1>
      <Suspense fallback={null}>
        <StartForm />
      </Suspense>
    </div>
  );
}
