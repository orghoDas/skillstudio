import { shareImage, shareSize } from "@/components/share-image";

export const alt = "SkillStudio: learn by building. Free courses in development, design, data and infrastructure.";
export const size = shareSize;
export const contentType = "image/png";

export default function Image() {
  return shareImage({ title: "Learn by building.", rows: [["topics", "development, design, data"], ["", "and infrastructure"], ["finish", "a certificate anyone can verify"]] });
}
