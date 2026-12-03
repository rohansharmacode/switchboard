import { Suspense } from "react";
import Link from "next/link";
import { CirclePlay } from "lucide-react";
import { StartForm } from "@/components/start/StartForm";
import { REPLAY_ID } from "@/components/start/presets";
import { Button } from "@/components/ui/button";
import { VerdaPrivacy } from "@/components/verda/VerdaPrivacy";
import { copy } from "@/lib/copy";
import { apiMode } from "@/lib/api";

export default function NewCampaign() {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-title font-semibold tracking-tight">{copy.console.newTitle}</h1>
          <p className="max-w-[72ch] text-small text-ink-2">{copy.start.newSubtitle}</p>
        </div>
        {apiMode === "mock" && (
          <Button asChild variant="secondary" size="md">
            <Link href={`/c/${REPLAY_ID}`}>
              <CirclePlay aria-hidden className="text-accent" />
              {copy.start.replayLink}
            </Link>
          </Button>
        )}
      </header>
      <Suspense fallback={null}>
        <StartForm />
      </Suspense>
      <VerdaPrivacy />
    </div>
  );
}
