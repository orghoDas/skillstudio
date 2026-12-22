import { expect } from "@playwright/test";
import { newLearner, test } from "./helpers";

const article = "/articles/system-design-from-scratch";

test("a guest finds and reads an article on a small phone", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => { if (["error", "warning"].includes(message.type())) problems.push(message.text()); });
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth), page.url()).toBe(320);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Deep dives,\s*one section\s*at a time\./);
  await fits();
  // Words from two different sections, in other forms than the text has.
  await page.getByRole("searchbox", { name: "Search articles" }).fill("caching queues worker");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: /matching “caching queues worker”/ })).toBeVisible();
  await fits();
  await page.getByRole("main").getByRole("link", { name: "System design from scratch" }).click();
  await expect(page.getByText("3 sections, 3 diagrams and 2 code samples")).toBeVisible();
  await fits();
  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Start with one server" })).toBeVisible();
  await fits();
  await page.getByRole("button", { name: "Sections" }).click();
  await page.getByRole("complementary", { name: "Sections" }).getByRole("link", { name: "Add a cache" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add a cache" })).toBeVisible();
  await page.getByRole("link", { name: "Next: Move slow work to a queue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Move slow work to a queue" })).toBeVisible();
  await page.getByRole("link", { name: "More in System design" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "System design" })).toBeVisible();
  await fits();
  await page.goto("/authors/sample-author");
  await expect(page.getByRole("heading", { level: 1, name: "Sample Author" })).toBeVisible();
  await fits();
  expect(problems).toEqual([]);
});

test("a short article is one page, with its headings beside it", async ({ page, request }) => {
  await page.goto("/articles/why-a-flex-item-wont-shrink");
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "The same thing in grid" }).click();
  await expect(page).toHaveURL(/#s-the-same-thing-in-grid$/);
  await expect(page.getByRole("heading", { name: "The same thing in grid" })).toBeInViewport();
  expect((await request.get("/articles/why-a-flex-item-wont-shrink/the-fix", { maxRedirects: 0 })).headers().location).toBe("/articles/why-a-flex-item-wont-shrink");
  for (const path of ["/articles/no-such-article", "/articles/no-such-article/one", `${article}/no-such-section`, "/topics/nothing", "/authors/nobody"]) expect((await request.get(path)).status(), path).toBe(404);
});

test("a reader saves an article and picks up where they stopped", async ({ page }) => {
  await page.goto(article);
  await page.getByRole("link", { name: "Sign in to save" }).click();
  await expect(page).toHaveURL(/next=%2Farticles%2Fsystem-design-from-scratch/);
  await newLearner(page, article);
  await page.getByRole("button", { name: "Save System design" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.getByRole("link", { name: "Start reading" }).click();
  await page.getByRole("button", { name: "Next: Add a cache" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add a cache" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Sections" }).getByRole("link", { name: "Start with one server" })).toContainText("read");

  await page.goto("/");
  await expect(page.getByText("1 of 3 sections read.")).toBeVisible();
  await page.getByRole("link", { name: "Library" }).first().click();
  const reading = page.getByRole("region", { name: "Continue reading" });
  await reading.getByRole("link", { name: "Next: Add a cache" }).click();
  await page.getByRole("button", { name: "Next: Move slow work" }).click();
  await page.getByRole("button", { name: "Finish article" }).click();
  await expect(page.getByRole("link", { name: "Read again" })).toBeVisible();
  await page.goto("/library");
  await expect(reading).toHaveCount(0);
  await expect(page.getByText("3 of 3 sections read")).toBeVisible();
  await page.getByRole("button", { name: "Remove System design from scratch" }).click();
  await expect(page.getByText("wait for you here.")).toBeVisible();
});
