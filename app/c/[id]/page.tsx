import { Suspense } from "react";
import { RunView } from "@/components/campaign/RunView";
import { SkeletonRows, SkeletonTiles } from "@/components/states/Skeletons";

export default function RunPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <SkeletonTiles count={3} />
          <SkeletonRows rows={4} />
        </div>
      }
    >
      <RunView params={params} />
    </Suspense>
  );
}
