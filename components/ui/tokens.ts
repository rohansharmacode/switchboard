/**
 * Class strings for the v2 design system. Every value reads a theme variable
 * (--radius, --accent, --accent-strong, --accent-soft, --canvas, --panel, --line,
 * --ink, --ink-2, --danger, --warn) and falls back to the v1 name until the
 * theme lands. Literal strings so Tailwind picks them up.
 */
export const tk = {
  /** The one corner radius. Used on every primitive. */
  radius: "rounded-[var(--radius,8px)]",
  canvas: "bg-[var(--canvas,var(--page))]",
  panel: "bg-[var(--panel,var(--paper))]",
  /** Sunken fill: tracks, wells, hover rows. Mixed from ink so it works on black and white. */
  sunken: "bg-[color-mix(in_oklab,var(--ink)_6%,var(--panel,var(--paper)))]",
  hover: "hover:bg-[color-mix(in_oklab,var(--ink)_6%,var(--panel,var(--paper)))]",
  line: "border-[var(--line,var(--rule-soft))]",
  lineStrong: "border-[color-mix(in_oklab,var(--ink)_22%,var(--panel,var(--paper)))]",
  muted: "text-[color-mix(in_oklab,var(--ink-2)_80%,var(--panel,var(--paper)))]",
  accentText: "text-[var(--accent)]",
  accentFill: "bg-[var(--accent-strong,var(--accent-fill))]",
  accentSoft: "bg-[var(--accent-soft)]",
  accentLine: "border-[color-mix(in_oklab,var(--accent)_45%,transparent)]",
  danger: "text-[var(--danger,var(--bad))]",
  dangerSoft: "bg-[color-mix(in_oklab,var(--danger,var(--bad))_10%,var(--panel,var(--paper)))]",
  dangerLine: "border-[color-mix(in_oklab,var(--danger,var(--bad))_35%,transparent)]",
  warn: "text-[var(--warn)]",
  warnSoft: "bg-[color-mix(in_oklab,var(--warn)_12%,var(--panel,var(--paper)))]",
  warnLine: "border-[color-mix(in_oklab,var(--warn)_35%,transparent)]",
  focus: "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_oklab,var(--accent)_45%,transparent)]",
} as const;
