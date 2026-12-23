import { expect } from "@playwright/test";
import { confirm, newMember, test } from "./helpers";

test("the health check reports the database", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
  expect(response.headers()["cache-control"]).toBe("no-store");
});

test("the frame marks the open page, jumps by keyboard, and keeps opened articles as tabs", async ({ page }) => {
  await page.goto("/articles/reading-a-query-plan");
  await expect(page.getByRole("navigation", { name: "Articles by topic" }).getByRole("link", { name: "Reading a PostgreSQL query plan" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("ControlOrMeta+k");
  const box = page.getByRole("combobox", { name: "Page or article" });
  await expect(box).toBeFocused();
  await box.fill("flex item");
  await expect(page.getByRole("option", { selected: true })).toContainText("Why a flex item");
  await expect(page.getByRole("option", { name: "Search every article for “flex item”" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Why a flex item/);
  const tabs = page.getByRole("navigation", { name: "Open pages" });
  await expect(tabs.getByRole("link", { name: "Why a flex item" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Reading a PostgreSQL" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Reading a PostgreSQL/);
  await tabs.getByRole("button", { name: "Close Why a flex item" }).click();
  await expect(tabs.getByRole("listitem")).toHaveCount(1);
  // An article keeps one tab, which goes back to the section that was open.
  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page.getByRole("complementary", { name: "Sections" })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Articles" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Articles" })).toBeVisible();
  await tabs.getByRole("link", { name: "Reading a PostgreSQL" }).click();
  await expect(page).toHaveURL(/\/articles\/reading-a-query-plan\/.+/);
  await expect(tabs.getByRole("listitem")).toHaveCount(1);
});

test("changes to a form aren't lost by a stray click", async ({ page }) => {
  await newMember(page, "/write");
  const bio = page.getByLabel("About you (optional)");
  await bio.fill("I look after databases.");
  await expect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Library" }).first().click();
  await confirm(page, "Cancel");
  await expect(bio).toHaveValue("I look after databases.");
});

test("controls on a phone are big enough to press", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/articles");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  for (const control of await page.locator("main a:visible, header a:visible, button:visible, select:visible, footer a:visible").all()) {
    // An article title's link covers its whole row, so the row is what a finger hits.
    const row = control.locator("xpath=ancestor::article[contains(@class, 'article-row')]");
    expect((await (await row.count() ? row : control).boundingBox())!.height, await control.innerText()).toBeGreaterThanOrEqual(44);
  }
  for (const field of await page.locator("select, input[type=search]").all()) await expect(field).toHaveCSS("font-size", "16px");
});

test("production pages use a fresh CSP nonce without blocking application scripts", async ({ page, request }) => {
  const policyErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /content security policy/i.test(message.text())) {
      policyErrors.push(message.text());
    }
  });
  const first = await page.goto("/");
  const second = await request.get("/");
  const policy = first?.headers()["content-security-policy"];
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(policy).not.toBe(second.headers()["content-security-policy"]);
  await page.getByRole("link", { name: "All articles", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Articles", exact: true })).toBeVisible();
  const missing = await page.goto("/not-a-page");
  expect(missing?.status()).toBe(404);
  expect(missing?.headers()["content-security-policy"]).toContain("'strict-dynamic'");
  await page.getByRole("link", { name: "Browse articles" }).click();
  await expect(page.getByRole("heading", { name: "Articles", exact: true })).toBeVisible();
  expect(policyErrors).toEqual([]);
});

test("search engines and shared links get what they need", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain("Sitemap: http://127.0.0.1:3100/sitemap.xml");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/articles/system-design-from-scratch", "/articles/system-design-from-scratch/add-a-cache", "/topics/system-design", "/authors/sample-author"]) expect(sitemap).toContain(`http://127.0.0.1:3100${path}<`);
  const feed = await request.get("/feed.xml");
  expect(feed.headers()["content-type"]).toContain("application/rss+xml");
  expect(await feed.text()).toMatch(/^<\?xml .*<item>/s);
  const page = await (await request.get("/articles/system-design-from-scratch")).text();
  const image = page.match(/property="og:image" content="([^"]+)"/)![1];
  const picture = await request.get(image);
  expect(picture.headers()["content-type"]).toBe("image/png");
  expect((await request.get("/articles/no-such-article/opengraph-image")).status()).toBe(404);
});
