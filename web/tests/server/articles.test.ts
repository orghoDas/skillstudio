import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { and, eq } from "drizzle-orm";
import * as service from "@/articles/service";
import { countWords, handleProblem, sectionSlug } from "@/articles/text";
import { database } from "@/db/client";
import { articles, articleSections, articleVersions, authorProfiles, staffGrants, topics, users, type permissions } from "@/db/schema";
import { listAudit } from "@/staff/people";
import { makeUser } from "./fixtures";

const db = database();
after(() => db.$client.end());

const refuses = (work: Promise<unknown>, message: RegExp) => assert.rejects(work, (error: Error) => error instanceof service.ArticleError && message.test(error.message));
const owned = async (article: { author: string; id: string }) => (await service.getOwnedArticle(article.author, article.id))!;
const topicId = async (slug = "databases") => (await service.activeTopics()).find((topic) => topic.slug === slug)!.id;

async function writer(trust: "new" | "trusted" | "blocked" = "new") {
  const { id } = await makeUser();
  await service.saveProfile(id, { handle: `w-${randomUUID().slice(0, 18)}`, publicName: "Test writer", bio: "", website: null });
  if (trust !== "new") await db.update(authorProfiles).set({ trust }).where(eq(authorProfiles.userId, id));
  return id;
}

async function staff(...granted: (typeof permissions[number])[]) {
  const { id } = await makeUser();
  if (granted.length) await db.insert(staffGrants).values(granted.map((permission) => ({ userId: id, permission })));
  return id;
}

/** A draft that is ready to publish. */
async function draft(author: string, sections = ["First", "Second"]) {
  const title = `Article ${randomUUID()}`;
  const article = { author, id: await service.createArticle(author, { title, topicId: await topicId() }) };
  const { article: { slug } } = await owned(article);
  const details = { title, summary: "What it covers.", topicId: await topicId(), slug };
  await service.updateDetails(author, article.id, details);
  const ids: string[] = [];
  for (const name of sections) {
    const id = await service.addSection(author, article.id, name);
    await service.updateSection(author, article.id, id, 1, { title: name, body: `Text of ${name}.` });
    ids.push(id);
  }
  return { ...article, details, sections: ids };
}

async function submitted(author: string) {
  const article = await draft(author);
  assert.equal(await service.publishDraft(author, article.id), "submitted");
  return { ...article, ...await submission(article) };
}
async function submission(article: { author: string; id: string }) {
  const { version } = await owned(article);
  return { versionId: version.id, submittedAt: version.submittedAt!.toISOString() };
}
async function published(author?: string) {
  const article = await draft(author ?? await writer("trusted"));
  assert.equal(await service.publishDraft(article.author, article.id), "published");
  return article;
}

test("titles, handles and word counts", () => {
  assert.equal(sectionSlug("Load balancing", ["load-balancing", "load-balancing-2"]), "load-balancing-3");
  assert.equal(sectionSlug("ক্যাশ", []), "section");
  assert.equal(sectionSlug("Opengraph image", []), "opengraph-image-2");
  assert.equal(handleProblem("ada-99"), null);
  for (const handle of ["ab", "Ada", "-ada", "a--b", "ada_l", "x".repeat(31), "admin", ""]) assert.ok(handleProblem(handle), handle);
  assert.equal(countWords("# Two words\n\nIt’s - fine.\n"), 4);
  assert.equal(countWords("One\n\n```mermaid\nflowchart LR\n A --> B\n```\n\nTwo\n\n```ts\nconst three = 3;\n```"), 6);
});

test("a profile needs a verified email and a free handle, and the handle is fixed after publishing", async () => {
  const details = { handle: `h-${randomUUID().slice(0, 18)}`, publicName: "Ada", bio: "", website: null };
  await refuses(service.saveProfile((await makeUser({ emailVerified: false })).id, details), /Verify your email/);
  await refuses(service.createArticle((await makeUser()).id, { title: "x", topicId: await topicId() }), /public profile/);
  const people = await Promise.all([makeUser(), makeUser(), makeUser()]);
  const results = await Promise.allSettled(people.map((person) => service.saveProfile(person.id, details)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1, "one person gets the handle");
  for (const result of results) if (result.status === "rejected") assert.match(result.reason.message, /isn’t available/);

  const author = await writer("trusted");
  const renamed = `r-${randomUUID().slice(0, 18)}`;
  await service.saveProfile(author, { ...details, handle: renamed });
  await published(author);
  await refuses(service.saveProfile(author, { ...details, handle: `${renamed}x` }), /can’t change after you publish/);
  await service.saveProfile(author, { ...details, handle: renamed, bio: "Writes about queues." });
  assert.equal((await service.getProfile(author))?.trust, "trusted", "saving a profile doesn't touch trust");
});

test("only the author sees or changes an article, whatever their role", async () => {
  const [mine, theirs] = [await draft(await writer()), await draft(await writer())];
  const outsiders = [mine.author, (await makeUser({ role: "admin" })).id, await staff("reviews_view", "reviews_decide", "articles_moderate")];
  for (const other of outsiders) {
    assert.equal(await service.getOwnedArticle(other, theirs.id), null);
    const attempts = [
      service.updateDetails(other, theirs.id, theirs.details), service.addSection(other, theirs.id, "x"),
      service.updateSection(other, theirs.id, theirs.sections[0], 2, { title: "x", body: "x" }), service.deleteSection(other, theirs.id, theirs.sections[0]),
      service.moveSection(other, theirs.id, theirs.sections[0], "down"), service.publishDraft(other, theirs.id), service.withdrawSubmission(other, theirs.id),
      service.startUpdate(other, theirs.id), service.deleteDraft(other, theirs.id), service.setWithdrawn(other, theirs.id, true),
    ];
    await Promise.all(attempts.map((attempt) => refuses(attempt, /can’t edit this article/)));
  }
  // Naming someone else's section inside your own article doesn't reach it.
  await refuses(service.updateSection(mine.author, mine.id, theirs.sections[0], 2, { title: "x", body: "x" }), /isn’t part/);
  await refuses(service.deleteSection(mine.author, mine.id, theirs.sections[0]), /isn’t part/);
  await refuses(service.moveSection(mine.author, mine.id, theirs.sections[0], "down"), /isn’t part/);
  assert.equal((await owned(theirs)).sections[0].body, "Text of First.");

  await db.update(users).set({ disabledAt: new Date() }).where(eq(users.id, mine.author));
  await refuses(service.addSection(mine.author, mine.id, "x"), /can’t edit/);
});

test("sections reorder, get their own addresses, and refuse an outdated save", async () => {
  const article = await draft(await writer(), ["Caching", "Caching", "Queues"]);
  const [first, second, third] = article.sections;
  assert.deepEqual((await owned(article)).sections.map((row) => row.slug), ["caching", "caching-2", "queues"]);
  await service.moveSection(article.author, article.id, third, "up");
  await service.moveSection(article.author, article.id, first, "up");
  assert.deepEqual((await owned(article)).sections.map((row) => row.id), [first, third, second]);

  assert.equal(await service.updateSection(article.author, article.id, first, 2, { title: "Caching", body: "One two three." }), 3);
  await refuses(service.updateSection(article.author, article.id, first, 2, { title: "Caching", body: "Old tab" }), /another tab/);
  const saves = await Promise.allSettled(["A", "B", "C"].map((body) => service.updateSection(article.author, article.id, first, 3, { title: "Caching", body })));
  assert.equal(saves.filter((save) => save.status === "fulfilled").length, 1, "one of three simultaneous saves wins");
  await service.updateSection(article.author, article.id, second, 2, { title: "Write-behind", body: "Text." });
  await service.deleteSection(article.author, article.id, first);
  assert.deepEqual((await owned(article)).sections.map((row) => row.slug), ["queues", "write-behind"]);
});

test("addresses are unique, and fixed once an article is published", async () => {
  const [one, two] = [await draft(await writer("trusted")), await draft(await writer())];
  await refuses(service.updateDetails(one.author, one.id, { ...one.details, slug: two.details.slug }), /has that address/);
  for (const slug of ["", "Bad Slug", "a--b", "-a"]) await refuses(service.updateDetails(one.author, one.id, { ...one.details, slug }), /lowercase/);
  const slug = `address-${randomUUID()}`;
  await service.updateDetails(one.author, one.id, { ...one.details, slug });
  await service.publishDraft(one.author, one.id);
  await service.startUpdate(one.author, one.id);
  await refuses(service.updateDetails(one.author, one.id, { ...one.details, slug: `${slug}-2` }), /can’t change/);
  await service.updateDetails(one.author, one.id, { ...one.details, slug, title: "New title" });
});

test("retired topics can't be chosen, but articles already in one stay editable", async () => {
  const [retired] = await db.insert(topics).values({ slug: `old-${randomUUID()}`, name: `Old ${randomUUID()}`, position: 99, active: true }).returning();
  const article = await draft(await writer());
  await service.updateDetails(article.author, article.id, { ...article.details, topicId: retired.id });
  await db.update(topics).set({ active: false }).where(eq(topics.id, retired.id));
  await service.updateDetails(article.author, article.id, { ...article.details, topicId: retired.id });
  await service.updateDetails(article.author, article.id, article.details);
  await refuses(service.updateDetails(article.author, article.id, { ...article.details, topicId: retired.id }), /topic/);
  await refuses(service.createArticle(article.author, { title: "x", topicId: randomUUID() }), /topic/);
});

test("a new author is reviewed, one article at a time, and becomes trusted on approval", async () => {
  const [author, reviewer] = [await writer(), await staff("reviews_view", "reviews_decide")];
  const empty = await service.createArticle(author, { title: "Empty", topicId: await topicId() });
  await refuses(service.publishDraft(author, empty), /Add a summary\. Add at least one section\./);
  await service.addSection(author, empty, "Blank");
  await refuses(service.publishDraft(author, empty), /Write the section “Blank”/);

  const [article, other] = [await submitted(author), await draft(author)];
  await refuses(service.publishDraft(author, other.id), /already have an article in review/);
  await refuses(service.addSection(author, article.id, "x"), /Withdraw/);
  await refuses(service.deleteDraft(author, article.id), /Withdraw/);
  assert.ok((await service.listReviews()).some((row) => row.id === article.versionId));

  await service.decideReview(reviewer, article.versionId, article.submittedAt, { publish: false, feedback: "Add a diagram." });
  assert.equal((await owned(article)).version.feedback, "Add a diagram.");
  assert.equal((await service.getProfile(author))?.trust, "new");
  await service.publishDraft(author, article.id);
  const again = await submission(article);
  await service.decideReview(reviewer, again.versionId, again.submittedAt, { publish: true });
  assert.equal((await owned(article)).article.status, "published");
  assert.equal((await service.getProfile(author))?.trust, "trusted");
  assert.equal(await service.publishDraft(author, other.id), "published", "the next one goes live directly");
  assert.deepEqual((await listAudit(1, { targetId: article.id })).items.map((item) => item.action),
    ["article.published", "article.submitted", "article.returned", "article.submitted"]);
});

test("two submissions at once from a new author: only one waits for review", async () => {
  const author = await writer();
  const [one, two] = [await draft(author), await draft(author)];
  const results = await Promise.allSettled([one, two].map((article) => service.publishDraft(author, article.id)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
});

test("reviews need permission, a different person, and the submission that was read", async () => {
  const [author, reviewer, viewer] = [await writer(), await staff("reviews_decide"), await staff("reviews_view", "articles_moderate")];
  const article = await submitted(author);
  const publish = { publish: true } as const;
  await refuses(service.decideReview(viewer, article.versionId, article.submittedAt, publish), /permission/);
  await refuses(service.decideReview(author, article.versionId, article.submittedAt, publish), /permission/);
  await db.insert(staffGrants).values({ userId: author, permission: "reviews_decide" });
  await refuses(service.decideReview(author, article.versionId, article.submittedAt, publish), /Another reviewer/);

  await service.withdrawSubmission(author, article.id);
  await refuses(service.decideReview(reviewer, article.versionId, article.submittedAt, publish), /already decided or withdrawn/);
  await service.updateSection(author, article.id, article.sections[0], 2, { title: "First", body: "Changed after the reviewer read it." });
  await service.publishDraft(author, article.id);
  await refuses(service.decideReview(reviewer, article.versionId, article.submittedAt, publish), /again/);

  const { submittedAt } = await submission(article);
  const results = await Promise.allSettled([publish, { publish: false, feedback: "No" } as const, publish]
    .map((decision) => service.decideReview(reviewer, article.versionId, submittedAt, decision)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1, "one decision wins");
});

test("an update keeps section identity and leaves the published version alone until it goes live", async () => {
  const article = await published();
  const before = await owned(article);
  await refuses(service.addSection(article.author, article.id, "x"), /Start an update/);
  await Promise.all([1, 2].map(() => service.startUpdate(article.author, article.id)));
  const update = await owned(article);
  assert.equal(update.version.number, 2);
  assert.deepEqual(update.sections.map((row) => row.key), before.sections.map((row) => row.key));
  assert.notEqual(update.sections[0].id, before.sections[0].id);
  await service.updateSection(article.author, article.id, update.sections[0].id, 1, { title: "Rewritten", body: "New text." });
  await refuses(service.updateSection(article.author, article.id, before.sections[0].id, before.sections[0].revision, { title: "x", body: "x" }), /isn’t part/);

  const live = () => db.select({ title: articleSections.title, slug: articleSections.slug }).from(articles)
    .innerJoin(articleSections, eq(articleSections.versionId, articles.publishedVersionId)).where(eq(articles.id, article.id)).orderBy(articleSections.position);
  assert.deepEqual((await live()).map((row) => row.title), ["First", "Second"]);
  await service.publishDraft(article.author, article.id);
  assert.deepEqual((await live())[0], { title: "Rewritten", slug: "rewritten" });
  const after = await owned(article);
  assert.deepEqual(after.article.firstPublishedAt, before.article.firstPublishedAt);
  assert.ok(after.article.lastPublishedAt! > before.article.lastPublishedAt!);
});

test("deleting an update keeps the article, deleting a first draft removes it", async () => {
  const article = await published();
  await service.startUpdate(article.author, article.id);
  assert.equal(await service.deleteDraft(article.author, article.id), false);
  assert.equal((await owned(article)).version.number, 1);
  const first = await draft(article.author);
  assert.equal(await service.deleteDraft(first.author, first.id), true);
  assert.equal((await db.select().from(articleVersions).where(eq(articleVersions.articleId, first.id))).length, 0);
});

test("authors can take an article down and put it back", async () => {
  const article = await published();
  await refuses(service.setWithdrawn(article.author, article.id, false), /isn’t taken down/);
  await service.setWithdrawn(article.author, article.id, true);
  await refuses(service.setWithdrawn(article.author, article.id, true), /isn’t published/);
  await service.setWithdrawn(article.author, article.id, false);
  assert.equal((await owned(article)).article.status, "published");
  await refuses(service.setWithdrawn((await draft(article.author)).author, (await draft(article.author)).id, true), /isn’t published/);
});

test("staff remove and restore articles, and the author can't work around it", async () => {
  const [article, moderator, reviewer] = [await published(), await staff("articles_moderate"), await staff("reviews_decide")];
  await refuses(service.removeArticle(reviewer, article.id, "Spam"), /permission/);
  await db.insert(staffGrants).values({ userId: article.author, permission: "articles_moderate" });
  await refuses(service.removeArticle(article.author, article.id, "Mine"), /Someone else/);
  await refuses(service.removeArticle(moderator, (await draft(article.author)).id, "x"), /never published/);

  await service.removeArticle(moderator, article.id, "Copied from another site.");
  const { article: row } = await owned(article);
  assert.deepEqual([row.status, row.removalReason], ["removed", "Copied from another site."]);
  await Promise.all([service.startUpdate(article.author, article.id), service.setWithdrawn(article.author, article.id, false), service.publishDraft(article.author, article.id)]
    .map((attempt) => refuses(attempt, /removed by our staff/)));
  await refuses(service.restoreArticle(article.author, article.id), /Someone else/);
  await service.restoreArticle(moderator, article.id);
  assert.equal((await owned(article)).article.status, "published");

  // One its author had taken down stays down when it's restored.
  await service.setWithdrawn(article.author, article.id, true);
  await service.removeArticle(moderator, article.id, "Again");
  await service.restoreArticle(moderator, article.id);
  assert.equal((await owned(article)).article.status, "withdrawn");
});

test("removing an article returns an update that was in review", async () => {
  const [author, reviewer, moderator] = [await writer("trusted"), await staff("reviews_decide"), await staff("articles_moderate")];
  const article = await published(author);
  await service.setAuthorTrust(moderator, author, "new");
  await service.startUpdate(author, article.id);
  assert.equal(await service.publishDraft(author, article.id), "submitted", "losing trust brings reviews back");
  const waiting = await submission(article);
  await service.removeArticle(moderator, article.id, "Spam");
  await refuses(service.decideReview(reviewer, waiting.versionId, waiting.submittedAt, { publish: true }), /already decided or withdrawn/);
});

test("a blocked author can't publish, and can't be approved by accident", async () => {
  const [author, reviewer, moderator] = [await writer(), await staff("reviews_decide"), await staff("articles_moderate")];
  const article = await submitted(author);
  await refuses(service.setAuthorTrust(reviewer, author, "blocked"), /permission/);
  await refuses(service.setAuthorTrust(moderator, (await makeUser()).id, "blocked"), /author profile/);
  await service.setAuthorTrust(moderator, author, "blocked");
  await refuses(service.decideReview(reviewer, article.versionId, article.submittedAt, { publish: true }), /already decided or withdrawn/);
  await refuses(service.publishDraft(author, article.id), /can’t publish/);
  await refuses(service.createArticle(author, { title: "x", topicId: await topicId() }), /can’t publish/);
  assert.equal((await listAudit(1, { targetId: author })).items[0].action, "author.trust_changed");
});

test("the database refuses states the app never writes", async () => {
  const article = await published();
  const other = await published();
  const broken = [
    db.update(articles).set({ status: "draft" }).where(eq(articles.id, article.id)),
    db.update(articles).set({ status: "removed" }).where(eq(articles.id, article.id)),
    db.update(articles).set({ publishedVersionId: (await owned(other)).version.id }).where(eq(articles.id, article.id)),
    db.update(articleVersions).set({ state: "in_review", submittedAt: null }).where(and(eq(articleVersions.articleId, article.id))),
    db.insert(articleVersions).values([2, 3].map((number) => ({ articleId: article.id, number, title: "x", topicId: article.details.topicId }))),
    db.update(authorProfiles).set({ handle: "Not Valid" }).where(eq(authorProfiles.userId, article.author)),
  ];
  for (const work of broken) await assert.rejects(work);
});
