import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { and, eq } from "drizzle-orm";
import { articleChanges } from "@/articles/changes";
import { dismissReports, findForStaff, getAuthorForStaff, getForStaff, listReported, reportArticle } from "@/articles/moderation";
import * as service from "@/articles/service";
import { addTopic, listTopics, moveTopic, renameTopic, setTopicActive } from "@/articles/topics";
import { database } from "@/db/client";
import { articleReports, authorProfiles, staffGrants, type permissions } from "@/db/schema";
import { listAudit } from "@/staff/people";
import { makeUser } from "./fixtures";

const db = database();
after(() => db.$client.end());

const refuses = (work: Promise<unknown>, message: RegExp) => assert.rejects(work, (error: Error) => error instanceof service.ArticleError && message.test(error.message));

async function staff(...granted: (typeof permissions[number])[]) {
  const { id } = await makeUser();
  await db.insert(staffGrants).values(granted.map((permission) => ({ userId: id, permission })));
  return id;
}

async function article(trust: "new" | "trusted" = "trusted") {
  const { id: author } = await makeUser();
  const slug = `m-${randomUUID().slice(0, 18)}`;
  await service.saveProfile(author, { handle: slug, publicName: "Test writer", bio: "", website: null });
  await db.update(authorProfiles).set({ trust }).where(eq(authorProfiles.userId, author));
  const topicId = (await service.activeTopics())[0].id;
  const id = await service.createArticle(author, { title: slug, topicId });
  await service.updateDetails(author, id, { title: slug, summary: "Summary", topicId, slug });
  const section = await service.addSection(author, id, "One");
  await service.updateSection(author, id, section, 1, { title: "One", body: "First.\n\nSecond." });
  await service.publishDraft(author, id);
  return { author, id, slug, section };
}
const statuses = async (id: string) => (await db.select({ status: articleReports.status }).from(articleReports).where(eq(articleReports.articleId, id))).map((row) => row.status).sort();
const spam = { reason: "spam", note: "" } as const;

test("a reader can have one open report on an article, and never on their own", async () => {
  const [target, reader] = [await article(), (await makeUser()).id];
  await refuses(reportArticle(target.author, target.slug, spam), /your own/);
  const results = await Promise.allSettled([1, 2].map(() => reportArticle(reader, target.slug, spam)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  await refuses(reportArticle(reader, target.slug, spam), /already reported/);
  assert.equal((await listReported()).find((row) => row.id === target.id)?.reports, 1);
  await service.setWithdrawn(target.author, target.id, true);
  await refuses(reportArticle((await makeUser()).id, target.slug, spam), /isn’t available/);
});

test("dismissing closes only the reports that were read, and removing settles the rest", async () => {
  const [target, moderator, reviewer] = [await article(), await staff("articles_moderate"), await staff("reviews_decide")];
  const [first, second] = [(await makeUser()).id, (await makeUser()).id];
  await reportArticle(first, target.slug, spam);
  const read = (await getForStaff(target.id))!.reports.map((report) => report.id);
  await reportArticle(second, target.slug, { reason: "copied", note: "From a book." });
  await refuses(dismissReports(reviewer, target.id, read), /permission/);
  await db.insert(staffGrants).values({ userId: target.author, permission: "articles_moderate" });
  await refuses(dismissReports(target.author, target.id, read), /your own/);
  await dismissReports(moderator, target.id, read);
  await refuses(dismissReports(moderator, target.id, read), /already decided/);
  assert.deepEqual(await statuses(target.id), ["dismissed", "open"]);
  await reportArticle(first, target.slug, spam);

  await service.removeArticle(moderator, target.id, "Copied.");
  assert.deepEqual(await statuses(target.id), ["dismissed", "upheld", "upheld"]);
  assert.ok(!(await listReported()).some((row) => row.id === target.id));
  assert.deepEqual((await listAudit(1, { targetId: target.id })).items.map((item) => item.action).slice(0, 2), ["article.removed", "reports.dismissed"]);
  assert.equal((await getForStaff(target.id))?.article.status, "removed", "staff can still read it");
});

test("staff find published articles but never drafts", async () => {
  const target = await article();
  const topicId = (await service.activeTopics())[0].id;
  const draft = await service.createArticle(target.author, { title: `Draft ${target.slug}`, topicId });
  assert.deepEqual((await findForStaff(target.slug)).map((row) => row.id), [target.id]);
  assert.equal(await getForStaff(draft), null);
  const author = await getAuthorForStaff(target.author);
  assert.deepEqual([author?.articles.length, author?.drafts], [1, 1]);
  assert.equal(await getAuthorForStaff((await makeUser()).id), null);
});

test("a returned article is compared with what the reviewer read", async () => {
  const [target, reviewer] = [await article("new"), await staff("reviews_decide")];
  const pending = async () => (await service.listReviews()).length && (await service.getOwnedArticle(target.author, target.id))!.version;
  const submitted = await pending();
  assert.ok(submitted);
  assert.equal((await service.getReview(submitted.id))?.before, null, "nothing to compare the first time");
  assert.equal(await service.decideReview(reviewer, submitted.id, submitted.submittedAt!.toISOString(), { publish: false, feedback: "More." }), target.id);
  await service.updateSection(target.author, target.id, target.section, 2, { title: "Renamed", body: "First.\n\nSecond, explained." });
  await service.addSection(target.author, target.id, "Two").then((id) => service.updateSection(target.author, target.id, id, 1, { title: "Two", body: "New." }));
  await service.publishDraft(target.author, target.id);
  const review = (await service.getReview(submitted.id))!;
  assert.equal(review.before?.kind, "returned");
  const changes = articleChanges(review.before!, { ...review.version, sections: review.sections });
  assert.deepEqual(changes.map((change) => [change.title, change.note]), [["Renamed", "Renamed from “One”"], ["Two", "New section"]]);
  assert.deepEqual(changes[0].hunks?.flat().filter((line) => line.kind !== "same"), [{ kind: "removed", text: "Second." }, { kind: "added", text: "Second, explained." }]);
});

test("a comparison names deleted and reordered sections", () => {
  const section = (key: string, body = key) => ({ key, title: key, body });
  const base = { title: "T", summary: "S" };
  assert.deepEqual(articleChanges({ ...base, sections: [section("a"), section("b")] }, { ...base, sections: [section("b"), section("a")] }).map((change) => change.title), ["Order of sections"]);
  assert.deepEqual(articleChanges({ ...base, sections: [section("a"), section("b")] }, { ...base, summary: "New", sections: [section("a")] }).map((change) => change.note), ["Changed", "Section deleted"]);
  assert.deepEqual(articleChanges({ ...base, sections: [section("a")] }, { ...base, sections: [section("a")] }), []);
});

test("topics need permission, keep their address, and one always stays open", async () => {
  const [manager, other] = [await staff("topics_manage"), await staff("articles_moderate")];
  const name = `Topic ${randomUUID().slice(0, 8)}`;
  await refuses(addTopic(other, name), /permission/);
  await addTopic(manager, name);
  await refuses(addTopic(manager, name.toUpperCase()), /already a topic/);
  await refuses(addTopic(manager, "数据库"), /Latin/);
  const find = async () => (await listTopics()).find((topic) => topic.name.startsWith(name))!;
  const topic = await find();
  await renameTopic(manager, topic.id, `${name} new`);
  assert.equal((await find()).slug, topic.slug);
  await refuses(renameTopic(manager, topic.id, (await listTopics())[0].name), /already a topic/);
  await moveTopic(manager, topic.id, "up");
  assert.equal((await listTopics()).at(-2)?.id, topic.id);
  await setTopicActive(manager, topic.id, false);
  assert.ok(!(await service.activeTopics()).some((item) => item.id === topic.id));
  await refuses(moveTopic(manager, randomUUID(), "up"), /no longer exists/);
  assert.deepEqual((await listAudit(1, { targetId: topic.id })).items.map((item) => [item.action, item.topic]).at(-1), ["topic.added", `${name} new`]);
});

test("the database refuses a decision without a person", async () => {
  const target = await article();
  await reportArticle((await makeUser()).id, target.slug, spam);
  await assert.rejects(db.update(articleReports).set({ status: "dismissed" }).where(and(eq(articleReports.articleId, target.id))));
});
