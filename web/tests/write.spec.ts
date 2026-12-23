import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { expect, type Page } from "@playwright/test";
import postgres from "postgres";
import sharp from "sharp";
import { confirm, newMember, test } from "./helpers";

loadEnvConfig(process.cwd());
const sql = postgres(process.env.DATABASE_URL!, { max: 1, idle_timeout: 1 });

const isSaved = (page: Page) => expect(page.locator(".writing-status")).toContainText("Saved");
const editor = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true });

/** Presses Tab, or Shift+Tab for something further back, until a control has the focus, as someone without a mouse would. */
async function tabTo(page: Page, role: "textbox" | "button" | "combobox" | "link", name: string | RegExp) {
  const target = page.getByRole(role, { name, exact: true }).first();
  await expect(target).toBeVisible();
  // Safari's Tab key visits only text fields unless Option is held or a setting is changed.
  const tab = page.context().browser()!.browserType().name() === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  const back = await target.evaluate((item) => document.activeElement !== document.body && Boolean(item.compareDocumentPosition(document.activeElement!) & Node.DOCUMENT_POSITION_FOLLOWING));
  for (let presses = 0; presses < 90; presses++) {
    if (await target.evaluate((item) => item === document.activeElement)) return;
    await page.keyboard.press(back ? `Shift+${tab}` : tab);
  }
  throw new Error(`Tab never reached ${name}`);
}

/** Someone with a profile and a draft that has one empty section, opened in the editor. */
async function writer(page: Page, trust = "new") {
  const email = await newMember(page);
  const [{ id: author }] = await sql`select id from users where email = ${email}`;
  const slug = `write-${randomUUID()}`;
  await sql`insert into author_profiles (user_id, handle, public_name, trust) values (${author}, ${slug.slice(0, 23)}, 'Test writer', ${trust})`;
  const [{ id: article }] = await sql`insert into articles (author_id, slug) values (${author}, ${slug}) returning id`;
  const [{ id: version }] = await sql`insert into article_versions (article_id, number, topic_id, title, summary) select ${article}, 1, id, 'Caching', 'How caches work.' from topics where slug = 'databases' returning id`;
  const [{ id: section }] = await sql`insert into article_sections (version_id, slug, title, position) values (${version}, 'reads', 'Reads', 1) returning id`;
  await page.goto(`/write/${article}/${section}`);
  await expect(editor(page)).toBeVisible();
  return { article, section, slug, body: async () => (await sql`select body from article_sections where id = ${section}`)[0].body as string };
}

test("a new person writes and submits an article with only the keyboard", async ({ page }) => {
  test.slow();
  const problems: string[] = [];
  // Firefox warns about a preloaded font when the computer is too busy to draw the page at once.
  page.on("console", (message) => { if (["error", "warning"].includes(message.type()) && !message.text().includes("preloaded with link preload")) problems.push(message.text()); });
  page.on("pageerror", (error) => problems.push(error.message));
  await newMember(page);
  await page.goto("/write");
  await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
  const type = async (name: string, value: string) => {
    await tabTo(page, "textbox", name);
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(value);
  };
  const press = async (role: "button" | "link", name: string | RegExp) => {
    await tabTo(page, role, name);
    await page.keyboard.press("Enter");
  };
  await type("Handle", "Admin");
  await press("button", "Save and start writing");
  await expect(page.getByText("That handle isn’t available.")).toBeInViewport();
  await expect(page.getByLabel("Handle")).toBeFocused();
  await expect(page.getByLabel("Handle")).toHaveAttribute("aria-invalid", "true");
  const handle = `k-${randomUUID().slice(0, 18)}`;
  await type("Handle", handle);
  await press("button", "Save and start writing");

  await expect(page.getByRole("heading", { level: 1, name: "New article" })).toBeVisible();
  await type("Title", "Scaling a small web app");
  await tabTo(page, "combobox", "Topic");
  await page.keyboard.press("S");
  await press("button", "Create draft");
  await expect(page.getByRole("heading", { level: 1, name: "Scaling a small web app" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit for review" })).toBeDisabled();

  for (const [index, title] of ["The problem", "Answer from memory", "Queues"].entries()) {
    await type("New section", title);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await tabTo(page, "textbox", "Text");
    await page.keyboard.type(`Why ${title.toLowerCase()} matters.`);
    if (index === 1) {
      await press("button", "Diagram");
      await press("button", "Flowchart");
      // The caret lands in the description.
      await page.keyboard.type("The cache answers first");
      await expect(page.getByRole("img", { name: "The cache answers first" })).toBeVisible();
    }
    if (index === 2) {
      await press("button", "Code");
      await page.keyboard.insertText("queue.push(job);");
      await expect(page.locator(".preview-panel .code-line")).toHaveText("queue.push(job);");
    }
    await isSaved(page);
    await press("link", "Scaling a small web app");
    await expect(page.locator("#main").getByRole("link", { name: title, exact: true })).toBeVisible();
  }

  await type("Summary", "Build a system one piece at a time.");
  await expect(page.getByText("Details saved")).toBeVisible();
  await press("button", "Submit for review");
  await expect(page.getByRole("heading", { name: "In review" })).toBeVisible();
  await press("link", "Answer from memory");
  await expect(page.getByRole("img", { name: "The cache answers first" })).toBeVisible();
  await expect(editor(page)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("the editor saves by itself, and says where a mistake is", async ({ page }) => {
  const { article, body } = await writer(page);
  await editor(page).fill("Intro\n\n```mermaid alt=\"Path\"\nflowchart LR\n  A -->\n```");
  await isSaved(page);
  expect(await body()).toContain("A -->");
  await page.getByRole("button", { name: "Line 5" }).click();
  expect(await editor(page).evaluate((area: HTMLTextAreaElement) => area.value.slice(area.selectionStart, area.selectionEnd))).toBe("  A -->");
  await page.keyboard.press("End");
  await page.keyboard.type(" B");
  await expect(page.getByRole("img", { name: "Path" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Line 5" })).toHaveCount(0);

  // Leaving at once saves first, without a question.
  await page.keyboard.type("[Last words]");
  await page.getByRole("link", { name: "Caching" }).click();
  await expect(page).toHaveURL(new RegExp(`/write/${article}$`));
  expect(await body()).toContain("[Last words]");
});

test("the preview follows the caret, and words are formatted from the toolbar or keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { article } = await writer(page);
  await editor(page).fill(Array.from({ length: 40 }, (_, index) => `Paragraph ${index + 1} says something.`).join("\n\n"));
  await isSaved(page);
  const preview = page.getByRole("region", { name: "Preview" });
  await expect(preview.getByText("Paragraph 40 says")).toBeInViewport();
  await editor(page).evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(0, 9));
  await page.keyboard.press("Shift"); // Browsers don't report a selection made by a script.
  await expect(preview.getByText("Paragraph 1 says")).toBeInViewport();
  await editor(page).press("ControlOrMeta+b");
  await expect(editor(page)).toHaveValue(/^\*\*Paragraph\*\* 1 says/);
  await page.getByRole("button", { name: "Heading", exact: true }).click();
  await expect(editor(page)).toHaveValue(/^## \*\*Paragraph\*\* 1 says/);
  await isSaved(page);

  await page.getByRole("button", { name: "Add section" }).click();
  await expect(page.locator(".status-bar")).toContainText("Section 2 of 2");
  await expect(page.getByLabel("Title")).toBeFocused();
  await page.keyboard.type("Writes");
  await isSaved(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(preview).toBeHidden();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(preview).toBeVisible();
  await page.goto(`/write/${article}/preview`);
  await expect(page.getByRole("heading", { level: 2, name: "Writes" })).toBeVisible();
});

test("text survives a lost connection and a change in another tab", async ({ page, context }) => {
  const { section, body } = await writer(page);
  await context.setOffline(true);
  await editor(page).fill("Written on a train.");
  await expect(page.getByText("Couldn’t save.")).toBeVisible();
  // Leaving asks, because saving first doesn't work.
  await page.getByRole("link", { name: "Caching" }).click();
  await confirm(page, "Cancel");
  await expect(editor(page)).toHaveValue("Written on a train.");
  await context.setOffline(false);
  await expect(page.locator(".writing-status")).toContainText("Saved", { timeout: 12_000 });
  expect(await body()).toBe("Written on a train.");
  await expect(page.getByText("Couldn’t save.")).toHaveCount(0);

  await sql`update article_sections set body = 'From another tab', revision = revision + 1 where id = ${section}`;
  await editor(page).fill("Mine");
  await expect(page.getByText("This section was changed in another tab.")).toBeVisible();
  await expect(editor(page)).toHaveValue("Mine");
  expect(await body()).toBe("From another tab");
});

test("images are added from the editor, and a trusted author publishes", async ({ page }) => {
  const { article, slug } = await writer(page, "trusted");
  const image = await sharp({ create: { width: 300, height: 100, channels: 3, background: "#777" } }).png().toBuffer();
  const choose = async (buffer: Buffer) => {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Image" }).click();
    await (await chooser).setFiles({ name: "box.png", mimeType: "image/png", buffer });
  };
  await choose(Buffer.from("not a picture"));
  await expect(page.getByText("This file isn’t an image we can read.")).toBeVisible();
  await choose(image);
  await expect(page.getByText("Describe the image between its square brackets.")).toBeVisible();
  await page.keyboard.type("A grey box");
  await expect(page.locator(".preview-panel").getByRole("img", { name: "A grey box" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await isSaved(page);
  await editor(page).press("ControlOrMeta+Shift+z");
  await expect(editor(page)).toHaveValue(/!\[A grey box\]\(\/images\//);
  await isSaved(page);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: test.info().outputPath("editor.png") });
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.screenshot({ path: test.info().outputPath("editor-phone.png"), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.getByRole("link", { name: "Caching" }).click();
  await page.screenshot({ path: test.info().outputPath("article.png"), fullPage: true });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("heading", { name: "This article is live" })).toBeVisible();
  expect((await page.request.get(`/articles/${slug}/reads`)).status()).toBe(200);

  await page.getByRole("button", { name: "Start an update" }).click();
  await expect(page.getByText("Published, update started")).toBeVisible();
  await expect(page.getByLabel("Address")).toHaveAttribute("readonly");
  await page.getByRole("button", { name: "Take down" }).click();
  await confirm(page, "Take down");
  await expect(page.getByRole("heading", { name: "You took this article down" })).toBeVisible();
  expect((await page.request.get(`/articles/${slug}/reads`)).status()).toBe(404);

  // Someone else sees nothing.
  await page.context().clearCookies();
  await newMember(page);
  expect((await page.goto(`/write/${article}`))!.status()).toBe(404);
});
