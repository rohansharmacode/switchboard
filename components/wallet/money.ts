import type { Pack } from "@/lib/api/types";

export function money(p: Pack["price"], digits?: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: p.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(p.amount / 100);
}

/** Price divided by credits, both from the pack the backend returned. */
export function perCredit(p: Pack): string {
  return money({ ...p.price, amount: p.credits > 0 ? p.price.amount / p.credits : 0 }, 3);
}
