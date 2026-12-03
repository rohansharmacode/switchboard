import { Suspense, type ReactNode } from "react";
import { CampaignShell, CampaignShellSkeleton } from "@/components/campaign/CampaignShell";

export default function CampaignLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<CampaignShellSkeleton />}>
      <CampaignShell params={params}>{children}</CampaignShell>
    </Suspense>
  );
}
