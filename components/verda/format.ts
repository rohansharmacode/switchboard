/** USD for LLM costs: tiny amounts keep six decimals so a single call never reads as zero. */
export function usd(n: number): string {
  if (n === 0) return "$0";
  return "$" + (n < 0.01 ? n.toFixed(6) : n.toFixed(4));
}
