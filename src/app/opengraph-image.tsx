import { ImageResponse } from "next/og";

// Imagen que muestran WhatsApp, LinkedIn, etc. al compartir el enlace de Walaw
export const alt = "Walaw — Vigilancia diaria de procesos judiciales en Colombia";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function ImagenParaCompartir() {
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
          background: "#1e2a4a",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: 20,
              background: "#ffffff",
              color: "#1e2a4a",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 60,
              fontWeight: 700,
            }}
          >
            W
          </div>
          <div style={{ fontSize: 56, fontWeight: 700 }}>Walaw</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>Entérate de lo que pasó en tus procesos antes de las 8:00 a. m.</div>
          <div style={{ fontSize: 32, color: "#c7d0e6" }}>Vigilancia diaria en la Rama Judicial para bufetes en Colombia · Prueba 15 días gratis</div>
        </div>
      </div>
    ),
    size
  );
}
