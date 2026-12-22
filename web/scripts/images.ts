import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { imageKey } from "../src/content/images";
import { readImage, writeImage } from "../src/content/image-store";
import { database } from "../src/db/client";
import { articleImages } from "../src/db/schema";

loadEnvConfig(process.cwd());

const [action, folder] = process.argv.slice(2);

/** Copies every image the database lists between the image store and a folder. Images already there are skipped, so it can be run again. */
async function main() {
  if (!folder || (action !== "save" && action !== "restore")) throw new Error("Usage: npm run images -- save <folder>, or npm run images -- restore <folder>");
  const images = await database().select({ id: articleImages.id, articleId: articleImages.articleId }).from(articleImages);
  const missing: string[] = [];
  let copied = 0;
  for (const image of images) {
    const key = imageKey(image.articleId, image.id);
    const file = path.join(folder, key);
    if (action === "save") {
      if (await stat(file).catch(() => null)) continue;
      const stored = await readImage(key);
      if (!stored) { missing.push(key); continue; }
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, Buffer.from(await new Response(stored).arrayBuffer()));
    } else {
      if (await readImage(key)) continue;
      const saved = await readFile(file).catch(() => null);
      if (!saved) { missing.push(key); continue; }
      await writeImage(key, saved);
    }
    copied++;
  }
  console.log(`${images.length} images listed: ${copied} copied, ${images.length - copied - missing.length} already there.`);
  if (missing.length) throw new Error(`Not found:\n${missing.join("\n")}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => database().$client.end());
