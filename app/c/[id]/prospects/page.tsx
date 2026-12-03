import { Suspense } from "react";
import { SkeletonRows } from "@/components/states/Skeletons";
import { ProspectsScreen } from "@/components/prospects/ProspectsScreen";

export default function ProspectsPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<SkeletonRows rows={6} />}>
      <ProspectsScreen params={params} />
    </Suspense>
  );
}
