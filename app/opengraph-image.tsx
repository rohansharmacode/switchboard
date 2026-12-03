import { ImageResponse } from "next/og";
import { LOGO_ACCENT, LOGO_CABLE } from "@/components/shell/Logo";
import { copy } from "@/lib/copy";

export const alt = `${copy.shell.productName}. ${copy.start.headline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const STEP = 40;
const COLS = Array.from({ length: 31 }, (_, i) => i * STEP);
const ROWS = Array.from({ length: 16 }, (_, i) => i * STEP);

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#fafafa",
          position: "relative",
        }}
      >
        {COLS.map((x) => (
          <div key={`v${x}`} style={{ position: "absolute", left: x, top: 0, width: 1, height: 630, background: "#ededed" }} />
        ))}
        {ROWS.map((y) => (
          <div key={`h${y}`} style={{ position: "absolute", top: y, left: 0, height: 1, width: 1200, background: "#ededed" }} />
        ))}
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="72" height="72" viewBox="0 0 24 24" fill="none">
            <rect width="24" height="24" rx="6" fill={LOGO_ACCENT} />
            <circle cx="7" cy="16" r="1.75" fill="#fff" fillOpacity="0.4" />
            <circle cx="17" cy="8" r="1.75" fill="#fff" fillOpacity="0.4" />
            <path d={LOGO_CABLE} stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="7" cy="8" r="2.25" fill="#fff" />
            <circle cx="17" cy="16" r="2.25" fill="#fff" />
          </svg>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 600, letterSpacing: -1.5, color: "#171717" }}>
            {copy.shell.productName}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 68,
            fontWeight: 600,
            lineHeight: 1.04,
            letterSpacing: -2.5,
            color: "#171717",
            maxWidth: 980,
          }}
        >
          {copy.start.headline}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 26, color: "#525252" }}>
          <div style={{ display: "flex", width: 12, height: 12, borderRadius: 12, background: LOGO_ACCENT }} />
          {copy.shell.poweredBy}
        </div>
      </div>
    ),
    size,
  );
}
