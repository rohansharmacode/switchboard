"use client";
import { useState } from "react";
import { useTopup } from "@/lib/api/queries";

/** Creates a checkout for a pack and opens it in a new tab. The tab opens first so popup blockers allow it. */
export function useCheckout() {
  const [failed, setFailed] = useState(false);
  const { mutateAsync, isPending } = useTopup();

  async function start(packId: string | undefined): Promise<boolean> {
    if (!packId) return false;
    setFailed(false);
    const tab = window.open("about:blank", "_blank");
    try {
      const { checkout_url } = await mutateAsync(packId);
      if (tab) tab.location.href = checkout_url;
      else window.open(checkout_url, "_blank");
      return true;
    } catch {
      tab?.close();
      setFailed(true);
      return false;
    }
  }

  return { start, isPending, failed };
}
