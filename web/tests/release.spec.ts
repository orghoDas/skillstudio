import { randomUUID } from "node:crypto";
import { expect, type Locator } from "@playwright/test";
import { emailLink, newLearner, password, test } from "./helpers";

test("the health check reports the database", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
  expect(response.headers()["cache-control"]).toBe("no-store");
});

test("a learner can sign up, study and pass a quiz with only the keyboard", async ({ page }) => {
  test.setTimeout(60_000);
  const email = `${randomUUID()}@example.test`;
  const reach = async (target: Locator) => {
    await expect(target).toBeVisible();
    for (let presses = 0; presses < 80; presses++) {
      if (await target.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press("Tab");
    }
    throw new Error(`Tab never reached ${target}`);
  };
  const type = async (label: string, value: string) => {
    await reach(page.getByLabel(label, { exact: true }));
    await page.keyboard.type(value);
  };
  const press = async (role: "button" | "link", name: string) => {
    await reach(page.getByRole(role, { name, exact: true }));
    await page.keyboard.press("Enter");
  };

  await page.goto("/sign-up?next=/courses/interface-systems");
  await type("Name", "Keyboard Learner");
  await type("Email", email);
  await type("Password", password);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await page.goto(await emailLink(email, "Verify your SkillStudio email"));
  await type("Email", email);
  await type("Password", password);
  await page.keyboard.press("Enter");
  await press("button", "Enroll for free");
  for (const next of ["Design for contrast", "Structure flexible variants"]) {
    await press("button", "Complete and continue");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(next);
  }
  await press("link", "Take the quiz to continue");
  await press("button", "Start");
  for (const [question, answer] of [[0, 'variant="primary"'], [1, "When the same need appears"]] as const) {
    const choices = page.getByRole("radiogroup").nth(question);
    await reach(choices.getByRole("radio").first());
    await page.keyboard.press("Space");
    for (let presses = 0; presses < 6 && !await choices.getByLabel(answer).isChecked(); presses++) await page.keyboard.press("ArrowDown");
    await expect(choices.getByLabel(answer)).toBeChecked();
  }
  await press("button", "Submit answers");
  await expect(page.getByRole("heading", { name: "You passed" })).toBeVisible();
});

test("the frame marks the open page, jumps by keyboard, and keeps opened articles as tabs", async ({ page }) => {
  await page.goto("/articles/reading-a-query-plan");
  await expect(page.getByRole("navigation", { name: "Articles by topic" }).getByRole("link", { name: "Reading a PostgreSQL query plan" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("ControlOrMeta+k");
  const box = page.getByRole("combobox", { name: "Page or article" });
  await expect(box).toBeFocused();
  await box.fill("flex item");
  await expect(page.getByRole("option", { selected: true })).toContainText("Why a flex item");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Why a flex item/);
  const tabs = page.getByRole("navigation", { name: "Open pages" });
  await expect(tabs.getByRole("link", { name: "Why a flex item" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Reading a PostgreSQL" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Reading a PostgreSQL/);
  await tabs.getByRole("button", { name: "Close Why a flex item" }).click();
  await expect(tabs.getByRole("listitem")).toHaveCount(1);
});

test("a note with unsaved changes isn't lost by a stray click", async ({ page }) => {
  await newLearner(page, "/courses/postgresql-performance");
  await page.getByRole("button", { name: "Enroll for free" }).click();
  const note = page.getByLabel("Your notes");
  await note.fill("Check the row estimates");
  await expect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "My learning" }).first().click();
  await expect(note).toHaveValue("Check the row estimates");
  await note.press("ControlOrMeta+s");
  await expect(page.getByText("Note saved")).toBeVisible();
  await expect(page.getByText("Unsaved changes", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "My learning" }).first().click();
  await expect(page.getByRole("heading", { name: "My learning" })).toBeVisible();
});

test("search engines and shared links get what they need", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain("Sitemap: http://127.0.0.1:3100/sitemap.xml");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("http://127.0.0.1:3100/courses/interface-systems");
  expect(sitemap).not.toContain("unpublished-instructor-workshop");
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
