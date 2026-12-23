import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import { GET as feed } from "@/app/feed.xml/route";
import { loadLibrary, markRead, progressOf, readNext, readerState, setSaved } from "@/articles/library";
import { articleTree, getArticle, getAuthor, listArticles, quickFind, movedSection, publicAddresses } from "@/articles/public";
import * as service from "@/articles/service";
import { database } from "@/db/client";
import { authorProfiles } from "@/db/schema";
import { makeUser } from "./fixtures";

process.env.BETTER_AUTH_URL ||= "http://127.0.0.1:3100";
const db = database();
after(() => db.$client.end());

const word = () => `zq${randomUUID().replace(/[^a-z]/g, "")}x`;
const find = async (query: string) => (await listArticles({ query, topic: "", sort: "", page: 1 })).items.map((article) => article.slug);

async function publish(sections: [string, string][], title = `Reading ${randomUUID()}`) {
  const { id: author } = await makeUser();
  const handle = `r-${randomUUID().slice(0, 18)}`;
  await service.saveProfile(author, { handle, publicName: `Author ${handle}`, bio: "", website: null });
  await db.update(authorProfiles).set({ trust: "trusted" }).where(eq(authorProfiles.userId, author));
  const topicId = (await service.activeTopics())[0].id;
  const id = await service.createArticle(author, { title, topicId });
  const { article: { slug } } = (await service.getOwnedArticle(author, id))!;
  await service.updateDetails(author, id, { title, summary: "Summary & <more>.", topicId, slug });
  for (const [name, body] of sections) await service.updateSection(author, id, await service.addSection(author, id, name), 1, { title: name, body });
  await service.publishDraft(author, id);
  const edit = async (from: string, title: string, body: string) => {
    const section = (await service.getOwnedArticle(author, id))!.sections.find((item) => item.title === from)!;
    await service.updateSection(author, id, section.id, section.revision, { title, body });
  };
  return { author, id, slug, handle, edit };
}

test("search covers every section of what is published, and nothing from a draft", async () => {
  const [first, second, later] = [word(), word(), word()];
  const article = await publish([["One", `About ${first}.`], ["Two", `About ${second}.`]]);
  assert.deepEqual(await find(`${first} ${second}`), [article.slug]);
  assert.deepEqual(await find(article.handle), [article.slug]);
  await service.startUpdate(article.author, article.id);
  await article.edit("Two", "Two", `About ${later}.`);
  assert.deepEqual([await find(second), await find(later)], [[article.slug], []]);
  await service.publishDraft(article.author, article.id);
  assert.deepEqual([await find(second), await find(later)], [[], [article.slug]]);
  // A result names the section with the words, and marks them.
  const [match] = (await listArticles({ query: later, topic: "", sort: "", page: 1 })).matches.values();
  assert.deepEqual([match.title, match.excerpt[1]], ["Two", later]);
  assert.equal((await quickFind(later)).articles[0].section?.slug, "two");
  // Search syntax and wildcards from a person are only text.
  for (const query of ["%", "'\"(!&|:*", "\\", "a:b & !c"]) await listArticles({ query, topic: "", sort: "", page: 1 });
  assert.deepEqual(await find(`${later.slice(0, 5)}%`), []);
});

test("a renamed section keeps its old links and its readers' progress", async () => {
  const article = await publish([["Old name", "Text"], ["Other", "Text"], ["Last", "Text"]]);
  const { id: reader } = await makeUser();
  assert.equal(await markRead(reader, article.slug, "old-name"), `/articles/${article.slug}/other`);
  assert.equal(await markRead(reader, article.slug, "missing"), null);
  await service.startUpdate(article.author, article.id);
  await article.edit("Old name", "New name", "Text");
  assert.equal(await movedSection((await getArticle(article.slug))!, "new-name"), null);
  await service.publishDraft(article.author, article.id);
  const now = (await getArticle(article.slug))!;
  assert.equal(await movedSection(now, "old-name"), "new-name");
  assert.equal(await movedSection(now, "never"), null);
  const progress = progressOf(now, (await readerState(reader, article.id)).read);
  assert.deepEqual([progress.done, progress.next?.title], [1, "Other"]);
});

test("the library holds saved and unfinished articles, for that reader only", async () => {
  const [one, two] = [await publish([["A", "Text"], ["B", "Text"]]), await publish([["A", "Text"], ["B", "Text"]])];
  const [{ id: reader }, { id: other }] = [await makeUser(), await makeUser()];
  assert.equal(await setSaved(reader, one.slug, true), true);
  assert.equal(await setSaved(reader, one.slug, true), true);
  assert.equal(await setSaved(reader, "no-such-article", true), false);
  await markRead(reader, two.slug, "a");
  const names = async (user: string) => { const { reading, finished, saved } = await loadLibrary(user); return { reading: reading.map((item) => item.article.slug), finished: finished.map((item) => item.article.slug), saved: saved.map((item) => item.article.slug) }; };
  assert.deepEqual(await names(reader), { reading: [two.slug], finished: [], saved: [one.slug] });
  assert.deepEqual(await names(other), { reading: [], finished: [], saved: [] });
  assert.equal(await markRead(reader, two.slug, "b"), `/articles/${two.slug}#finished`);
  await setSaved(reader, one.slug, false);
  assert.deepEqual(await names(reader), { reading: [], finished: [two.slug], saved: [] });
  assert.ok(!(await readNext((await getArticle(one.slug))!, reader)).some((item) => item.id === two.id || item.id === one.id));
});

test("taking an article down removes it everywhere at once", async () => {
  const title = `Gone ${word()}`;
  const article = await publish([["A", "Text"], ["B", "Text"]], title);
  const { id: reader } = await makeUser();
  await setSaved(reader, article.slug, true);
  await markRead(reader, article.slug, "a");
  const places = async () => {
    const [library, addresses, tree, rss] = await Promise.all([loadLibrary(reader), publicAddresses(), articleTree(), feed().then((response) => response.text())]);
    return [
      Boolean(await getArticle(article.slug)), Boolean(await getAuthor(article.handle)), (await find(title)).length === 1, library.saved.length === 1, library.reading.length === 1,
      addresses.some(({ path }) => path === `/articles/${article.slug}/b`), addresses.some(({ path }) => path === `/authors/${article.handle}`),
      tree.topics.some((topic) => topic.articles.some(({ slug }) => slug === article.slug)), rss.includes(title),
    ];
  };
  assert.deepEqual(await places(), Array(9).fill(true));
  assert.match(await (await feed()).text(), /Summary &amp; &lt;more&gt;\./);
  await service.setWithdrawn(article.author, article.id, true);
  assert.deepEqual(await places(), Array(9).fill(false));
  assert.equal(await markRead(reader, article.slug, "b"), null);
});
