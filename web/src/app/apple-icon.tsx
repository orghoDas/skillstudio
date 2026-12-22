import { ImageResponse } from "next/og";
import { imageFonts } from "@/components/share-image";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, background: "#000", color: "#fff", fontFamily: "Code", fontWeight: 700, fontSize: 130 }}>
      S<div style={{ width: 44, height: 94, background: "#fff" }} />
    </div>,
    { ...size, fonts: await imageFonts() },
  );
}
