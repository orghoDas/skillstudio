import { expect, test } from "@playwright/test";

test("search finds published courses and links to course details", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Learn by building." })).toBeVisible();
  const search = page.getByRole("search", { name: "Course search" });
  await search.getByRole("searchbox").fill("TypeScript");
  await search.getByRole("button", { name: "Find a course" }).click();
  await expect(page.getByRole("heading", { name: "1 course matching “TypeScript”" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "TypeScript for Real Projects" }).click();
  await expect(page.getByRole("heading", { name: "TypeScript for Real Projects" })).toBeVisible();
  await expect(page.getByText("Unions and narrowing")).toBeVisible();
  const response = await page.request.get(page.url());
  expect(await response.text()).not.toContain("Private lesson content fixture.");
  await page.getByText("Build a typed feature").click();
  await expect(page.getByText("Type a network response")).toBeVisible();
});

test("filters reset and pagination only lists published courses", async ({ page }) => {
  await page.goto("/courses");
  await expect(page.getByRole("heading", { name: "8 courses", exact: true })).toBeVisible();
  await expect(page.locator("article")).toHaveCount(6);
  await page.getByRole("navigation", { name: "Catalog pages" }).getByRole("link", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.locator("article")).toHaveCount(2);
  await page.getByRole("combobox", { name: "Topic", exact: true }).selectOption("data");
  await page.getByRole("combobox", { name: "Level", exact: true }).selectOption("beginner");
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("shortest");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "SQL for Curious Builders" })).toBeVisible();
  await page.getByRole("link", { name: "Reset filters" }).click();
  await expect(page.getByRole("heading", { name: "8 courses", exact: true })).toBeVisible();
});

test("private course URLs and wildcard searches reveal no private records", async ({ request, page }) => {
  for (const slug of ["unpublished-instructor-workshop", "archived-catalog-workshop", "nonexistent-course"]) {
    const response = await request.get(`/courses/${slug}`);
    expect(response.status()).toBe(404);
    const body = await response.text();
    expect(body).not.toMatch(/Private draft details|Archived workshop details/);
  }
  await page.goto("/courses?q=%25");
  await expect(page.getByRole("heading", { name: "0 courses matching “%”" })).toBeVisible();
  await page.goto("/courses?q=%00TypeScript");
  await expect(page.getByRole("heading", { name: "1 course matching “TypeScript”" })).toBeVisible();
  await page.goto("/courses?q=Unpublished");
  await expect(page.getByRole("heading", { name: "0 courses matching “Unpublished”" })).toBeVisible();
});

test("navigation and catalog fit a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Find a course" })).toBeVisible();
  await page.getByRole("link", { name: "View all courses" }).click();
  await expect(page.getByRole("heading", { name: "Course catalog", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const control of await page.locator("main a:visible, header a:visible, button:visible, select:visible").all()) {
    // A course title's link covers its whole row, so the row is what a finger hits.
    const row = control.locator("xpath=ancestor::article[contains(@class, 'course-row')]");
    const target = await row.count() ? row : control;
    expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  for (const row of await page.locator(".course-row").all()) {
    await row.scrollIntoViewIfNeeded();
    expect(await row.evaluate((element) => {
      const { left, bottom } = element.getBoundingClientRect();
      return document.elementFromPoint(left + 4, bottom - 8)?.closest("a")?.getAttribute("href") ?? null;
    })).toMatch(/^\/courses\//);
  }
  for (const field of await page.locator("select, input[type=search]").all()) {
    await expect(field).toHaveCSS("font-size", "16px");
  }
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
  await page.getByRole("link", { name: "View all courses" }).click();
  await expect(page.getByRole("heading", { name: "Course catalog", exact: true })).toBeVisible();
  const missing = await page.goto("/not-a-page");
  expect(missing?.status()).toBe(404);
  expect(missing?.headers()["content-security-policy"]).toContain("'strict-dynamic'");
  await page.getByRole("link", { name: "Browse the course catalog" }).click();
  await expect(page.getByRole("heading", { name: "Course catalog", exact: true })).toBeVisible();
  expect(policyErrors).toEqual([]);
});
