"use client";

import Link from "next/link";
import { CirclePlay } from "lucide-react";
import { REPLAY_ID } from "@/components/start/presets";
import { Button } from "@/components/ui/button";
import { useApiMode, useDemoMode } from "@/lib/api/useMode";
import { copy } from "@/lib/copy";

/** Link to the finished replay campaign. Mock and demo mode only: the live backend has no such campaign. */
export function ReplayLink() {
  const mode = useApiMode();
  const demo = useDemoMode();
  if (mode !== "mock" || demo) return null;
  return (
    <Button asChild variant="secondary" size="md">
      <Link href={`/c/${REPLAY_ID}`}>
        <CirclePlay aria-hidden className="text-accent" />
        {copy.start.replayLink}
      </Link>
    </Button>
  );
}
