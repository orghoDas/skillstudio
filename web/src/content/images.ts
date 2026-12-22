import "server-only";

import { randomUUID } from "node:crypto";
import { and, count, eq, inArray, ne } from "drizzle-orm";
import sharp from "sharp";
import { database, type Database } from "@/db/client";
import { articleImages, articles } from "@/db/schema";
import { deleteImages, readImage, writeImage } from "./image-store";

export const maxUpload = 4 * 1024 * 1024;
export const maxImages = 100;
const formats = ["png", "jpeg", "webp"];

/** An expected refusal whose message is safe to show. */
export class ImageError extends Error {}

export const imageKey = (articleId: string, id: string) => `articles/${articleId}/${id}.webp`;

/**
 * Redraws an upload as WebP. The new file has only the picture: the location and
 * other details a camera adds are gone, and so is anything hidden in the original.
 */
async function redraw(bytes: Buffer) {
  if (bytes.length > maxUpload) throw new ImageError("Images can be up to 4 MB.");
  try {
    const picture = sharp(bytes, { limitInputPixels: 40_000_000 });
    if (!formats.includes((await picture.metadata()).format ?? "")) throw new ImageError("Use a PNG, JPEG or WebP image.");
    return await picture.rotate().resize({ width: 2000, height: 8000, fit: "inside", withoutEnlargement: true }).webp({ quality: 88 }).toBuffer({ resolveWithObject: true });
  } catch (error) {
    if (error instanceof ImageError) throw error;
    throw new ImageError("This file isn’t an image we can read. Use a PNG, JPEG or WebP image.");
  }
}

/** Adds an image to someone's own article. */
export async function addImage(userId: string, articleId: string, bytes: Buffer) {
  const db = database();
  const [own] = await db.select({ images: count(articleImages.id) }).from(articles).leftJoin(articleImages, eq(articleImages.articleId, articles.id))
    .where(and(eq(articles.id, articleId), eq(articles.authorId, userId), ne(articles.status, "removed"))).groupBy(articles.id);
  if (!own) throw new ImageError("You can’t edit this article.");
  if (own.images >= maxImages) throw new ImageError(`An article can have up to ${maxImages} images.`);
  const { data, info } = await redraw(bytes);
  const id = randomUUID();
  const key = imageKey(articleId, id);
  await writeImage(key, data);
  try {
    await db.insert(articleImages).values({ id, articleId, width: info.width, height: info.height, bytes: info.size });
  } catch (error) {
    await deleteImages([key]);
    throw error;
  }
  return { id, width: info.width, height: info.height };
}

/** Finds an image. Removing an article takes its images away from everyone but moderators. */
export async function findImage(id: string) {
  const [image] = await database().select({ articleId: articleImages.articleId, status: articles.status }).from(articleImages)
    .innerJoin(articles, eq(articles.id, articleImages.articleId)).where(eq(articleImages.id, id));
  return image ? { removed: image.status === "removed", read: () => readImage(imageKey(image.articleId, id)) } : null;
}

/** The sizes of an article's own images. One from another article isn't found. */
export async function imageSizes(db: Pick<Database, "select">, articleId: string, ids: (string | undefined)[]) {
  const wanted = ids.filter((id) => id !== undefined);
  const rows = wanted.length ? await db.select({ id: articleImages.id, width: articleImages.width, height: articleImages.height })
    .from(articleImages).where(and(eq(articleImages.articleId, articleId), inArray(articleImages.id, wanted))) : [];
  return new Map(rows.map(({ id, ...size }) => [id, size]));
}
