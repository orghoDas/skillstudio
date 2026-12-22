import { shareImage, shareSize } from "@/components/share-image";

export const alt = "SkillStudio: deep dives, one section at a time. Free articles by developers and researchers.";
export const size = shareSize;
export const contentType = "image/png";

export default function Image() {
  return shareImage({ title: "Deep dives, one section at a time.", rows: [["authors", "developers and researchers"], ["inside", "diagrams, code and math"], ["price", "free to read, open to write"]] });
}
