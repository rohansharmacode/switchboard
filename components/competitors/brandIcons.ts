// Brand marks bundled from simple-icons (CC0), so the best known names never
// depend on the network. Keyed by bare host.
import { siBrave, siGumroad, siLemonsqueezy, siPaddle, siStripe } from "simple-icons";

export type BrandIcon = { title: string; path: string; hex: string };

const pick = (i: { title: string; path: string; hex: string }): BrandIcon => ({ title: i.title, path: i.path, hex: i.hex });

export const BRAND_ICONS: Record<string, BrandIcon> = {
  "stripe.com": pick(siStripe),
  "paddle.com": pick(siPaddle),
  "gumroad.com": pick(siGumroad),
  "lemonsqueezy.com": pick(siLemonsqueezy),
  "brave.com": pick(siBrave),
};
