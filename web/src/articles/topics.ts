import "server-only";

import { asc, count, eq, max } from "drizzle-orm";
import { recordAudit, type AuditAction } from "@/audit/record";
import { database } from "@/db/client";
import { articles, articleVersions, topics } from "@/db/schema";
import { staffPermissions } from "@/staff/permissions";
import { refuse, type Transaction } from "./service";
import { slugify } from "./text";

/** Every topic in order, with how many articles were published in it. */
export async function listTopics() {
  return database().select({ id: topics.id, slug: topics.slug, name: topics.name, active: topics.active, articles: count(articles.id) }).from(topics)
    .leftJoin(articleVersions, eq(articleVersions.topicId, topics.id)).leftJoin(articles, eq(articles.publishedVersionId, articleVersions.id))
    .groupBy(topics.id).orderBy(asc(topics.position), asc(topics.name));
}

/** Locks every topic, so two changes to their order or names can't cross. */
async function change(actorId: string, work: (tx: Transaction, all: (typeof topics.$inferSelect)[], record: (action: AuditAction, targetId: string, detail: Record<string, string>) => Promise<void>) => Promise<void>) {
  await database().transaction(async (tx) => {
    const all = await tx.select().from(topics).orderBy(asc(topics.position), asc(topics.name)).for("update");
    if (!(await staffPermissions(tx, actorId)).permissions.has("topics_manage")) return refuse("You don’t have permission to change topics.");
    await work(tx, all, (action, targetId, detail) => recordAudit(tx, { actorId, action, targetType: "topic", targetId, detail }));
  });
}

const clash = (all: { id: string; name: string }[], name: string, except?: string) => all.some((topic) => topic.id !== except && topic.name.toLowerCase() === name.toLowerCase());

export async function addTopic(actorId: string, name: string) {
  await change(actorId, async (tx, all, record) => {
    const slug = slugify(name, "").slice(0, 80);
    if (!slug) return refuse("Use a name with Latin letters or numbers, because the topic’s address is made from it.");
    if (clash(all, name) || all.some((topic) => topic.slug === slug)) return refuse("There is already a topic with that name.");
    const [{ last }] = await tx.select({ last: max(topics.position) }).from(topics);
    const [topic] = await tx.insert(topics).values({ slug, name, position: (last ?? 0) + 1 }).onConflictDoNothing().returning({ id: topics.id });
    if (!topic) return refuse("There is already a topic with that name.");
    await record("topic.added", topic.id, { name });
  });
}

/** The address stays, so links to the topic keep working. */
export async function renameTopic(actorId: string, topicId: string, name: string) {
  await change(actorId, async (tx, all, record) => {
    const topic = all.find(({ id }) => id === topicId) ?? refuse("That topic no longer exists.");
    if (clash(all, name, topicId)) return refuse("There is already a topic with that name.");
    if (topic.name === name) return;
    await tx.update(topics).set({ name }).where(eq(topics.id, topicId));
    await record("topic.renamed", topicId, { from: topic.name, to: name });
  });
}

/** A retired topic keeps its articles and page, but nobody can choose it. */
export async function setTopicActive(actorId: string, topicId: string, active: boolean) {
  await change(actorId, async (tx, all, record) => {
    const topic = all.find(({ id }) => id === topicId) ?? refuse("That topic no longer exists.");
    if (topic.active === active) return;
    if (!active && all.filter((item) => item.active).length === 1) return refuse("Authors need at least one topic to choose from.");
    await tx.update(topics).set({ active }).where(eq(topics.id, topicId));
    await record(active ? "topic.restored" : "topic.retired", topicId, { name: topic.name });
  });
}

export async function moveTopic(actorId: string, topicId: string, direction: "up" | "down") {
  await change(actorId, async (tx, all, record) => {
    const index = all.findIndex(({ id }) => id === topicId);
    if (index < 0) return refuse("That topic no longer exists.");
    const other = all[index + (direction === "up" ? -1 : 1)];
    if (!other) return;
    const order = [...all];
    [order[index], order[order.indexOf(other)]] = [other, all[index]];
    for (const [position, topic] of order.entries()) if (topic.position !== position + 1) await tx.update(topics).set({ position: position + 1 }).where(eq(topics.id, topic.id));
    await record("topic.moved", topicId, { name: all[index].name });
  });
}
