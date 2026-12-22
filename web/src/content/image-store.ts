import "server-only";

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";

/** A folder, for local development and tests. A deployment always uses Vercel Blob. */
const folder = () => process.env.VERCEL ? undefined : process.env.IMAGE_FOLDER;
const inFolder = (key: string) => path.join(/* turbopackIgnore: true */ process.cwd(), folder()!, key);

export async function writeImage(key: string, bytes: Buffer) {
  if (!folder()) {
    await put(key, bytes, { access: "private", contentType: "image/webp" });
    return;
  }
  await mkdir(path.dirname(inFolder(key)), { recursive: true });
  await writeFile(inFolder(key), bytes);
}

export async function readImage(key: string): Promise<BodyInit | null> {
  if (!folder()) return (await get(key, { access: "private" }))?.stream ?? null;
  return readFile(inFolder(key)).then((bytes) => new Uint8Array(bytes), () => null);
}

export async function deleteImages(keys: string[]) {
  if (!keys.length) return;
  if (!folder()) await del(keys);
  else await Promise.all(keys.map((key) => rm(inFolder(key), { force: true })));
}
