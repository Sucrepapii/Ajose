import { ImageResponse } from "next/og";

export const alt = "No Wahala: Run the Circle | Àjọṣe";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0B3022",
          border: "12px solid #D4A843",
          padding: "56px",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            display: "flex",
            padding: "8px 22px",
            borderRadius: "999px",
            backgroundColor: "#124A35",
            border: "2px solid #D4A843",
            color: "#D4A843",
            fontSize: 22,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            fontFamily: "sans-serif",
            fontWeight: 700,
            marginBottom: 32,
          }}
        >
          ajose.ng/play
        </div>

        <div
          style={{
            fontSize: 82,
            color: "#F3EEE3",
            textAlign: "center",
            lineHeight: 1.05,
            marginBottom: 20,
          }}
        >
          No Wahala: Run the Circle
        </div>

        <div
          style={{
            fontSize: 32,
            color: "#D4A843",
            textAlign: "center",
            fontFamily: "sans-serif",
            maxWidth: 880,
          }}
        >
          Can you survive 12 months of Nigerian Ajo without the group chat exploding?
        </div>

        <div
          style={{
            marginTop: 40,
            fontSize: 26,
            color: "#F3EEE3",
            opacity: 0.78,
            fontStyle: "italic",
          }}
        >
          Turn by turn, no wahala.
        </div>
      </div>
    ),
    { ...size }
  );
}
