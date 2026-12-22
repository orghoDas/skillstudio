import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import * as service from "@/articles/service";
import { getArticle } from "@/articles/public";
import { GET as diagramRoute } from "@/app/diagrams/[file]/route";
import { renderArticle } from "@/content/article-content";
import { clearDraftDiagrams, loadDiagrams, maxDiagrams, maxDiagramSource } from "@/content/diagrams";
import { addImage, findImage, imageKey, ImageError, maxUpload } from "@/content/images";
import { diagramTemplates } from "@/content/templates";
import { codeMeta, findMedia } from "@/content/markdown";
import { database } from "@/db/client";
import { articles, authorProfiles, diagrams } from "@/db/schema";
import { makeUser } from "./fixtures";

process.env.IMAGE_FOLDER = ".images";
delete process.env.VERCEL;

const db = database();
after(() => db.$client.end());

const render = async (body: string, articleId: string = randomUUID()) => {
  const { content, headings } = await renderArticle(db, articleId, body);
  return { html: renderToStaticMarkup(content), headings };
};
const picture = (width = 60, height = 40) => sharp({ create: { width, height, channels: 3, background: "#888" } });
const file = (articleId: string, id: string) => `.images/${imageKey(articleId, id)}`;

async function draft() {
  const { id: author } = await makeUser();
  await service.saveProfile(author, { handle: `c-${randomUUID().slice(0, 18)}`, publicName: "Test writer", bio: "", website: null });
  await db.update(authorProfiles).set({ trust: "trusted" }).where(eq(authorProfiles.userId, author));
  const title = `Content ${randomUUID()}`;
  const topicId = (await service.activeTopics())[0].id;
  const id = await service.createArticle(author, { title, topicId });
  const { article: { slug } } = (await service.getOwnedArticle(author, id))!;
  await service.updateDetails(author, id, { title, summary: "What it covers.", topicId, slug });
  const section = await service.addSection(author, id, "First");
  let revision = 1;
  const write = async (body: string) => { await service.updateSection(author, id, section, revision, { title: "First", body }); revision += 1; };
  return { author, id, slug, write };
}

test("code options give a title, a description and marked lines", () => {
  assert.deepEqual(codeMeta('title="app.ts" {1,3-5}'), { title: "app.ts", alt: undefined, marked: new Set([1, 3, 4, 5]) });
  assert.deepEqual(codeMeta(null), { title: undefined, alt: undefined, marked: new Set() });
  assert.ok(codeMeta("{1-999999999}").marked.size <= 1001);
  assert.deepEqual(findMedia('Text\n\n```mermaid alt="Flow"\nflowchart LR\n```\n\n![ A ](/x.png)'), {
    diagrams: [{ source: "flowchart LR", alt: "Flow", line: 3 }], images: [{ id: undefined, alt: "A", line: 7 }], code: 0,
  });
});

test("headings are lowered, linked and listed without clashing", async () => {
  const { html, headings } = await render("# Top\n\n## Caching\n\n## Caching\n\n### With `code`\n\nNote[^1]\n\n[^1]: Source.");
  assert.doesNotMatch(html, /<h1/);
  assert.deepEqual(headings, [
    { id: "s-top", text: "Top", depth: 2 }, { id: "s-caching", text: "Caching", depth: 2 }, { id: "s-caching-1", text: "Caching", depth: 2 }, { id: "s-with-code", text: "With code", depth: 3 },
  ]);
  assert.match(html, /<h2 id="s-top">Top<a class="heading-link" href="#s-top" aria-label="Link to “Top”">#<\/a><\/h2>/);
  for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${target}"`), target);
});

test("code keeps its exact text, with numbered and marked lines", async () => {
  const source = "/* one\n   two */\nconst a = 1;\n\nexport { a };";
  const { html } = await render(`\`\`\`ts title="a.ts" {3}\n${source}\n\`\`\`\n\n\`\`\`\nsingle\n\`\`\``);
  assert.match(html, /<strong>a\.ts<\/strong>ts/);
  assert.equal(html.match(/class="numbered"/g)?.length, 1);
  assert.equal(html.match(/<mark/g)?.length, 1);
  const [block] = html.match(/<pre[^>]*>.*?<\/pre>/s)!;
  assert.equal(block.replace(/<[^>]+>/g, "").replace(/\n$/, ""), source);
});

test("math becomes MathML, and a single dollar stays a dollar", async () => {
  const { html } = await render("It costs $5 or $6.\n\n$$\nx^2\n$$\n\nInline $$y$$.\n\n$$\n\\badcommand{\n$$");
  assert.match(html, /costs \$5 or \$6/);
  assert.ok(html.match(/<math/g)!.length >= 2);
  assert.match(html, /role="region" aria-label="Formula" tabindex="0"/i);
  assert.doesNotMatch(html, /style=/);
});

test("diagrams are drawn once and served with a strict policy", async () => {
  const source = `flowchart LR\n  A[${randomUUID().slice(0, 8)}] --> B`;
  const { html } = await render(`\`\`\`mermaid title="Path" alt="A leads to B"\n${source}\n\`\`\``);
  const hash = html.match(/src="\/diagrams\/([0-9a-f]{64})\.svg" alt="A leads to B" width="\d+" height="\d+"/)![1];
  assert.match(html, /<figcaption>Path<\/figcaption>/);
  assert.match(html, /View as text/);
  await db.update(diagrams).set({ drawing: "KEPT" }).where(eq(diagrams.hash, hash));
  assert.match((await render(`\`\`\`mermaid\n${source}\n\`\`\``)).html, /KEPT/);

  const get = (name: string) => diagramRoute(new Request("http://x"), { params: Promise.resolve({ file: name }) });
  const response = await get(`${hash}.svg`);
  assert.match(response.headers.get("content-security-policy")!, /default-src 'none'.*sandbox/);
  assert.match(await response.text(), /^<svg/);
  for (const name of [hash, `${"0".repeat(64)}.svg`, "../x.svg"]) assert.equal((await get(name)).status, 404);
});

test("a diagram with a mistake says where, and limits hold", async () => {
  assert.match((await render("```mermaid\nflowchart LR\n  A -->\n```")).html, /can’t be drawn.*line 2/s);
  const long = `flowchart LR\n${"A-->B\n".repeat(maxDiagramSource / 6)}`;
  const many = Array.from({ length: maxDiagrams + 1 }, (_, index) => `flowchart LR\n  A${index}`);
  assert.ok("error" in (await loadDiagrams(db, [long])).get(long)!);
  const result = await loadDiagrams(db, many);
  assert.equal([...result.values()].filter((item) => "error" in item).length, 1);
});

test("every diagram the editor offers draws", async () => {
  const drawn = await loadDiagrams(db, diagramTemplates.map(([, source]) => source));
  for (const [name, source] of diagramTemplates) assert.ok(!("error" in drawn.get(source)!), name);
});

test("only drawings that no published article uses are cleared", async () => {
  const article = await draft();
  const [live, unused] = [`flowchart LR\n  Live${randomUUID().slice(0, 8)}`, `flowchart LR\n  Unused${randomUUID().slice(0, 8)}`];
  await article.write(`\`\`\`mermaid alt="One box"\n${live}\n\`\`\``);
  await service.publishDraft(article.author, article.id);
  const drawn = await loadDiagrams(db, [live, unused]);
  const hashes = [live, unused].map((source) => { const found = drawn.get(source)!; return "hash" in found ? found.hash : ""; });
  await db.update(diagrams).set({ createdAt: new Date(0) }).where(inArray(diagrams.hash, hashes));
  await clearDraftDiagrams();
  assert.deepEqual((await db.select({ hash: diagrams.hash }).from(diagrams).where(inArray(diagrams.hash, hashes))).map((row) => row.hash), [hashes[0]]);
});

test("hostile content is harmless", async () => {
  const { html } = await render([
    "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "<iframe src='https://evil.example'></iframe>",
    "[a](javascript:alert(1)) [b](data:text/html,x) [c](//evil.example) [d](https://ok.example)",
    "![t](https://evil.example/track.png) ![d](data:image/png;base64,AAAA)",
    "$$\n\\href{javascript:alert(1)}{x} \\includegraphics{https://evil.example/x.png} \\htmlStyle{color:red}{y}\n$$",
    "$$\n\\def\\a{\\a\\a}\\a\n$$",
    "| a |\n|:-:|\n| b |",
    '```"><script>alert(2)</script>\nx\n```',
  ].join("\n\n"));
  assert.doesNotMatch(html, /<(script|iframe|object|embed|form)/i);
  // Tags only: the same words as visible text do nothing.
  const tags = html.match(/<[a-z][^>]*>/gi)!.join("\n");
  assert.doesNotMatch(tags, /\son\w+=|\sstyle=|href="(javascript|data):|src="(https?:|data:|\/\/)/i);
  assert.match((await render("[e](/\\evil.example)")).html, /href="\/%5Cevil/);
  for (const link of tags.match(/<a [^>]*evil[^>]*>|<a [^>]*ok\.example[^>]*>/g)!) assert.match(link, /rel="noopener noreferrer nofollow ugc"/);

  const attack = '%%{init: {"securityLevel":"loose","themeCSS":"* { background: url(https://evil.example) }"}}%%\nflowchart LR\n  A["<img src=x onerror=alert(1)>"] --> B\n  click A "javascript:alert(1)"';
  const drawn = (await loadDiagrams(db, [attack])).get(attack)!;
  if (!("error" in drawn)) {
    const [{ svg }] = await db.select().from(diagrams).where(eq(diagrams.hash, drawn.hash));
    assert.doesNotMatch(svg.match(/<[a-z][^>]*>/gi)!.join("\n"), /<script|<foreignObject|\son\w+=|javascript:|evil\.example/i);
  }
});

test("uploads are redrawn without their details, and refused when they aren't pictures", async () => {
  const { author, id } = await draft();
  const photo = await picture(3000, 1000).withExif({ IFD0: { Copyright: "SECRET-PLACE" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const image = await addImage(author, id, photo);
  // Turned upright, then made to fit.
  assert.deepEqual([image.width, image.height], [1000, 3000]);
  const stored = Buffer.from(await new Response(await (await findImage(image.id))!.read()).arrayBuffer());
  const details = await sharp(stored).metadata();
  assert.deepEqual([details.format, details.exif, details.orientation], ["webp", undefined, undefined]);
  assert.equal(stored.includes("SECRET-PLACE"), false);

  const refuses = (bytes: Buffer, message: RegExp, who = author) => assert.rejects(addImage(who, id, bytes), (error: Error) => error instanceof ImageError && message.test(error.message));
  await refuses(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'), /PNG, JPEG or WebP/);
  await refuses(await picture().gif().toBuffer(), /PNG, JPEG or WebP/);
  await refuses(Buffer.from("not a picture"), /PNG, JPEG or WebP/);
  await refuses(photo.subarray(0, 300), /PNG, JPEG or WebP/);
  await refuses(await picture(9000, 9000).png().toBuffer(), /PNG, JPEG or WebP/);
  await refuses(Buffer.alloc(maxUpload + 1), /4 MB/);
  await refuses(photo, /can’t edit/, (await makeUser()).id);
});

test("an article shows only its own images", async () => {
  const [mine, other] = [await draft(), await draft()];
  const image = await addImage(mine.author, mine.id, await picture().png().toBuffer());
  const body = `![A grey box](/images/${image.id} "Figure 1")`;
  assert.match((await render(body, mine.id)).html, new RegExp(`<figure><img src="/images/${image.id}" alt="A grey box" width="60" height="40"[^>]*/><figcaption>Figure 1</figcaption></figure>`));
  assert.match((await render(body, other.id)).html, /Image not available: A grey box/);
});

test("publishing waits for working, described diagrams and images", async () => {
  const article = await draft();
  const problems = async () => service.publishDraft(article.author, article.id).then(() => "", (error: Error) => error.message);
  const image = await addImage(article.author, article.id, await picture().png().toBuffer());
  for (const [body, message] of [
    ["```mermaid\nflowchart LR\n  A -->\n```", /“First”, line 3: Fix the diagram: Expected a node id/],
    ["Text\n\n```mermaid\nflowchart LR\n  A --> B\n```", /line 3: Describe the diagram/],
    ["![x](https://elsewhere.example/a.png)", /line 1: Upload this image/],
    [`![](/images/${image.id})`, /line 1: Describe the image/],
  ] as const) {
    await article.write(body);
    assert.match(await problems(), message);
  }
  await article.write(`![A box](/images/${image.id})\n\n\`\`\`mermaid alt="A to B"\nflowchart LR\n  A --> B\n\`\`\``);
  assert.equal(await problems(), "");

  assert.equal((await getArticle(article.slug))?.sections[0].title, "First");
  await db.update(articles).set({ status: "removed", removalReason: "Test", removedFrom: "published" }).where(eq(articles.id, article.id));
  assert.equal(await getArticle(article.slug), null);
  assert.equal((await findImage(image.id))?.removed, true);
});

test("deleting a draft that was never published deletes its images", async () => {
  const article = await draft();
  const image = await addImage(article.author, article.id, await picture().png().toBuffer());
  await access(file(article.id, image.id));
  assert.equal(await service.deleteDraft(article.author, article.id), true);
  await assert.rejects(access(file(article.id, image.id)));
  assert.equal(await findImage(image.id), null);
});
