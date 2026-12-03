import { Suspense } from "react";
import { SkeletonRows } from "@/components/states/Skeletons";
import { OutreachScreen } from "@/components/outreach/OutreachScreen";

export default function OutreachPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<SkeletonRows rows={3} />}>
      <OutreachScreen params={params} />
    </Suspense>
  );
}
