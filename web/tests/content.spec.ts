import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { expect } from "@playwright/test";
import postgres from "postgres";
import sharp from "sharp";
import { newLearner, test } from "./helpers";

loadEnvConfig(process.cwd());
const sql = postgres(process.env.DATABASE_URL!, { max: 1, idle_timeout: 1 });

const fence = "```";
const body = (image: string) => `# Reading *once*

Caches keep **recent** answers[^1]. It costs $5, or $$O(1)$$ time. See [the paper](https://example.com/paper).

${fence}ts title="cache.ts" {2}
const cache = new Map<string, string>();
export const read = (key: string) => cache.get(key) ?? load(key); // ${"a long line ".repeat(12)}
${fence}

${fence}mermaid title="How a read works" alt="A read tries the cache first, then the database"
flowchart LR
  U[Browser] --> C{Cached?}
  C -->|yes| R[Return the page]
  C -->|no| D[(Database)]
  D --> R
${fence}

${fence}mermaid
flowchart LR
  A -->
${fence}

$$
\\text{hit rate} = \\frac{\\sum_{i=1}^{n} h_i}{n} \\qquad \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}
$$

$$
\\wrong{
$$

![A grey box](${image} "Figure 1: a box")

![Tracker](https://example.com/track.png)

| Store | Speed |
|:------|------:|
| Memory | 100 ns |

- [x] Measured
- [ ] Shipped

> A quote.

<script>window.hacked = true</script> <img src=x onerror="window.hacked = true"> [bad](javascript:window.hacked=true)

[^1]: A source.
`;

test("an article with every kind of content reads well and nothing is blocked", async ({ page, baseURL }) => {
  const problems: string[] = [];
  page.on("console", (message) => { if (["error", "warning"].includes(message.type())) problems.push(message.text()); });
  page.on("pageerror", (error) => problems.push(error.message));

  const email = await newLearner(page);
  const [{ id: author }] = await sql`select id from users where email = ${email}`;
  const slug = `content-${randomUUID()}`;
  await sql`insert into author_profiles (user_id, handle, public_name) values (${author}, ${slug.slice(0, 28).replace(/-$/, "")}, 'Test writer')`;
  const [{ id: article }] = await sql`insert into articles (author_id, slug) values (${author}, ${slug}) returning id`;

  // Uploading
  const address = `/api/articles/${article}/images`;
  const data = await sharp({ create: { width: 640, height: 200, channels: 3, background: "#777" } }).png().toBuffer();
  const upload = (headers: Record<string, string>, to = address, content = data) => page.request.post(to, { headers: { "content-type": "image/png", ...headers }, data: content });
  const own = { origin: baseURL! };
  expect((await upload({})).status()).toBe(403);
  expect((await upload({ origin: "https://evil.example" })).status()).toBe(403);
  expect((await upload(own, `/api/articles/${randomUUID()}/images`)).status()).toBe(400);
  expect((await upload(own, address, Buffer.alloc(4 * 1024 * 1024 + 1))).status()).toBe(413);
  const uploaded = await upload(own);
  expect(uploaded.status()).toBe(201);
  const image = `/images/${(await uploaded.json()).id}`;

  const [{ id: version }] = await sql`insert into article_versions (article_id, number, topic_id, title, state)
    select ${article}, 1, id, 'Caching', 'published' from topics where slug = 'databases' returning id`;
  await sql`insert into article_sections (version_id, slug, title, position, body) values (${version}, 'reads', 'Reads', 1, ${body(image)}), (${version}, 'writes', 'Writes', 2, 'Text')`;
  await sql`update articles set status = 'published', published_version_id = ${version}, first_published_at = now(), last_published_at = now() where id = ${article}`;

  // Reading, as a guest would
  await page.context().clearCookies();
  await page.goto(`/articles/${slug}/reads`);
  await expect(page.getByRole("heading", { level: 1, name: "Reads" })).toBeVisible();
  const link = page.getByRole("link", { name: "Link to “Reading once”" });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#s-reading-once$/);

  for (const name of ["A read tries the cache first, then the database", "A grey box"]) {
    const picture = page.getByRole("img", { name });
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((item: HTMLImageElement) => item.complete && item.naturalWidth)).toBeGreaterThan(100);
  }
  await page.getByText("View as text").click();
  await expect(page.locator(".diagram-text")).toContainText("Browser");
  await expect(page.getByText("This diagram can’t be drawn.")).toBeVisible();
  await expect(page.getByText("Image not available: Tracker")).toBeVisible();
  await expect(page.locator("math").first()).toBeVisible();
  expect(await page.locator("mfrac").first().evaluate((item) => item.getBoundingClientRect().height)).toBeGreaterThan(30);
  expect(await page.getByRole("cell", { name: "100 ns" }).evaluate((item) => getComputedStyle(item).textAlign)).toBe("right");
  await expect(page.locator(".code-line").first()).toHaveText("const cache = new Map<string, string>();");
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);

  await page.setViewportSize({ width: 375, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  // Before the screenshots, which add a stylesheet that WebKit reports as blocked.
  expect(problems).toEqual([]);
  await page.screenshot({ path: test.info().outputPath("phone.png"), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: test.info().outputPath("desktop.png"), fullPage: true });
});
