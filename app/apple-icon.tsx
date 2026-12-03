import { ImageResponse } from "next/og";
import { LOGO_ACCENT, LOGO_CABLE } from "@/components/shell/Logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: LOGO_ACCENT }}>
        <svg width="180" height="180" viewBox="2 2 20 20" fill="none">
          <circle cx="7" cy="16" r="1.75" fill="#fff" fillOpacity="0.4" />
          <circle cx="17" cy="8" r="1.75" fill="#fff" fillOpacity="0.4" />
          <path d={LOGO_CABLE} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7" cy="8" r="2" fill="#fff" />
          <circle cx="17" cy="16" r="2" fill="#fff" />
        </svg>
      </div>
    ),
    size,
  );
}
