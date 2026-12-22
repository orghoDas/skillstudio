import { create } from "qrcode";

/** A QR code as an SVG path on a grid of size by size, which also works in a PDF. */
export function qrPath(value: string) {
  const { size, data } = create(value).modules;
  return { size, path: Array.from(data, (dark, index) => dark ? `M${index % size} ${Math.floor(index / size)}h1v1h-1z` : "").join("") };
}
