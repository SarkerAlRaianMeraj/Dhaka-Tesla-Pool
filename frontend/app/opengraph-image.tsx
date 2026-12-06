import { ImageResponse } from "next/og";

/**
 * The preview card shown when the site is shared on Facebook, WhatsApp, X or
 * Slack, and that search engines may show beside a result. Drawn at build time
 * from plain shapes and the default font, so it needs no network and no asset.
 */
export const alt = "Dhaka Tesla Pool — Share a seat. Split the fare.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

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
          padding: "72px 80px",
          background: "linear-gradient(135deg, #0b1220 0%, #12263f 60%, #1d4ed8 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "#ef4444",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 40,
              fontWeight: 800,
            }}
          >
            T
          </div>
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }}>
            Dhaka Tesla Pool
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 84, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>
            Share a seat. Split the fare.
          </div>
          <div style={{ fontSize: 36, color: "#cbd5e1" }}>
            Survive Dhaka traffic — shared Tesla rides with an upfront, per-seat fare.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
