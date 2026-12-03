/**
 * Class strings for the v2 design system, built only from the theme's token classes
 * (--radius, --canvas, --panel, --panel-2, --line, --line-strong, --ink, --ink-2, --ink-3,
 * --accent, --accent-strong, --accent-on, --accent-soft, --danger, --warn and their soft fills).
 * Literal strings so Tailwind picks them up.
 */
export const tk = {
  /** The one corner radius. Every named radius resolves to --radius. */
  radius: "rounded-box",
  canvas: "bg-canvas",
  panel: "bg-panel",
  /** Sunken fill: tracks, wells, table heads. */
  sunken: "bg-panel-2",
  hover: "hover:bg-panel-2",
  line: "border-line",
  lineStrong: "border-line-strong",
  muted: "text-ink-3",
  accentText: "text-accent",
  accentFill: "bg-accent-strong",
  accentSoft: "bg-accent-soft",
  accentLine: "border-accent/40",
  danger: "text-danger",
  dangerSoft: "bg-danger-soft",
  dangerLine: "border-danger/35",
  warn: "text-warn",
  warnSoft: "bg-warn-soft",
  warnLine: "border-warn/35",
  /** Focus ring that grows in, so keyboard focus is easy to follow. */
  focus:
    "outline-none focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/45 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas",
} as const;
