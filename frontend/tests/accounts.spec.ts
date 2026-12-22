import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { expect, test as base, type Page } from "@playwright/test";

const outbox = ".outbox";
const password = "learn-by-building-1";

// Each test gets its own client address, so sign-in limits don't leak between tests.
const test = base.extend({
  extraHTTPHeaders: async ({}, use) => {
    const id = randomUUID();
    await use({ "x-forwarded-for": `2001:db8:${id.slice(0, 4)}:${id.slice(4, 8)}::1` });
  },
});

async function emailLink(to: string, subject: string) {
  let link = "";
  await expect.poll(async () => {
    const files = (await readdir(outbox).catch(() => [])).sort().reverse();
    for (const file of files) {
      const mail = JSON.parse(await readFile(`${outbox}/${file}`, "utf8").catch(() => "{}") || "{}");
      if (mail.to === to && mail.subject === subject) return link = mail.text.match(/https?:\/\/\S+/)[0];
    }
    return "";
  }).not.toBe("");
  return link;
}

async function signUp(page: Page, email: string) {
  await page.getByLabel("Name", { exact: true }).fill("Test Learner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
}

async function signIn(page: Page, email: string, secret = password) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function newLearner(page: Page, next = "/learn") {
  const email = `${randomUUID()}@example.test`;
  await page.goto(`/sign-up?next=${encodeURIComponent(next)}`);
  await signUp(page, email);
  await page.goto(await emailLink(email, "Verify your SkillStudio email"));
  await expect(page.getByText("Email verified. Sign in to continue.")).toBeVisible();
  await signIn(page, email);
  await page.waitForURL(`**${next}`);
  return email;
}

test("a student registers, verifies, enrolls, resumes, and finishes a course", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /content security policy|hydrat/i.test(message.text())) problems.push(message.text());
  });

  await page.goto("/courses/sql-for-curious-builders");
  await page.getByRole("link", { name: "Sign in to enroll" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  const email = `${randomUUID()}@example.test`;
  await signUp(page, email);

  await page.goto("/sign-in?next=%2Fcourses%2Fsql-for-curious-builders");
  await signIn(page, email);
  await expect(page.getByText("Verify your email before signing in.")).toBeVisible();

  await page.goto(await emailLink(email, "Verify your SkillStudio email"));
  await signIn(page, email);
  await page.waitForURL("**/courses/sql-for-curious-builders");
  await page.getByRole("button", { name: "Enroll for free" }).click();

  await expect(page.getByRole("heading", { name: "Select, filter, and sort", level: 1 })).toBeVisible();
  await expect(page.getByText("Lesson 1 of 4")).toBeVisible();
  await page.getByLabel("Your notes").fill("Remember <b>WHERE</b> runs first");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Note saved")).toBeVisible();
  await expect(page.getByLabel("Your notes")).toHaveValue("Remember <b>WHERE</b> runs first");
  await page.getByRole("button", { name: "Bookmark", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove bookmark" })).toBeVisible();
  await page.getByRole("button", { name: "Complete and continue" }).click();

  await expect(page.getByRole("heading", { name: "Join related tables", level: 1 })).toBeVisible();
  await expect(page.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\//);

  await page.goto("/saved");
  await expect(page.getByText("Remember <b>WHERE</b> runs first")).toBeVisible();
  await expect(page.getByRole("link", { name: "Select, filter, and sort" })).toHaveCount(2);

  await page.goto("/learn");
  await expect(page.getByText("1 of 4 lessons")).toBeVisible();
  await page.getByRole("link", { name: "Continue learning" }).click();
  await expect(page.getByRole("heading", { name: "Join related tables", level: 1 })).toBeVisible();
  for (const next of ["Aggregate with groups", "Rank rows with window functions"]) {
    await page.getByRole("button", { name: "Complete and continue" }).click();
    await expect(page.getByRole("heading", { name: next, level: 1 })).toBeVisible();
  }
  await page.getByRole("button", { name: "Complete and continue" }).click();
  await expect(page.getByText("You finished SQL for Curious Builders.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Completed" })).toBeVisible();
  await expect(page.getByText("4 of 4 lessons")).toBeVisible();
  expect(problems).toEqual([]);
});

test("guests can open previews but no other lesson or workspace page", async ({ page, request }) => {
  await page.goto("/courses/interface-systems");
  await page.getByRole("link", { name: /Preview/ }).click();
  await expect(page.getByText("This sample lesson is open to everyone.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Complete and continue" })).toHaveCount(0);
  await expect(page.getByText("Design for contrast")).toBeVisible();
  expect(await (await request.get(page.url())).text()).not.toContain("Private lesson content fixture.");
  for (const path of ["/learn", "/saved", "/account", "/learn/interface-systems"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toContain("/sign-in");
  }
  expect((await request.get("/courses/interface-systems/lessons/not-an-id")).status()).toBe(404);
});

test("a reset link signs out other devices and works once", async ({ page, browser, extraHTTPHeaders }) => {
  const email = await newLearner(page);
  const other = await browser.newContext({ extraHTTPHeaders });
  const phone = await other.newPage();
  await phone.goto("/forgot-password");
  await phone.getByLabel("Email").fill(email);
  await phone.getByRole("button", { name: "Send reset link" }).click();
  await expect(phone.getByText("If that address has an account")).toBeVisible();
  const link = await emailLink(email, "Reset your SkillStudio password");
  await phone.goto(link);
  await phone.getByLabel("New password").fill("a-different-password-2");
  await phone.getByRole("button", { name: "Save new password" }).click();
  await expect(phone.getByText("Password changed. Sign in with your new password.")).toBeVisible();

  await page.goto("/learn");
  await expect(page).toHaveURL(/\/sign-in/);
  await signIn(page, email);
  await expect(page.getByText("That email and password don’t match.")).toBeVisible();
  await phone.goto(link);
  await expect(phone.getByRole("heading", { name: "Link expired" })).toBeVisible();
  await signIn(page, email, "a-different-password-2");
  await page.waitForURL("**/learn");
  await other.close();
});

test("account settings change the name and password, then sign out", async ({ page }) => {
  await newLearner(page, "/account");
  await page.getByLabel("Name", { exact: true }).fill("Renamed Learner");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name saved")).toBeVisible();
  await page.getByLabel("Current password").fill("wrong-password-0");
  await page.getByLabel("New password").fill("a-different-password-2");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your current password isn’t right.")).toBeVisible();
  await page.getByLabel("Current password").fill(password);
  await page.getByLabel("New password").fill("a-different-password-2");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount$/);
});

test("return links stay in the app and private pages aren't cached", async ({ page }) => {
  const email = await newLearner(page);
  const private_ = await page.request.get("/learn");
  expect(private_.headers()["cache-control"]).toContain("no-store");
  expect(private_.headers()["content-security-policy"]).toContain("'strict-dynamic'");
  await page.context().clearCookies();
  await page.goto("/sign-in?next=https%3A%2F%2Fevil.test");
  await signIn(page, email);
  await page.waitForURL("http://127.0.0.1:3100/learn");
});

test("workspace and lesson pages fit a phone, and sheets open", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await newLearner(page, "/courses/linux-fundamentals");
  await page.getByRole("button", { name: "Add to wishlist" }).click();
  await expect(page.getByRole("button", { name: "Remove from wishlist" })).toBeVisible();
  await page.goto("/saved");
  await expect(page.getByRole("link", { name: "Linux Fundamentals" })).toBeVisible();
  await page.goto("/courses/linux-fundamentals");
  await page.getByRole("button", { name: "Enroll for free" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Navigate and inspect files");
  const outline = page.getByRole("complementary", { name: "Course lessons" });
  await expect(outline).toBeHidden();
  await page.getByRole("button", { name: "Lessons" }).click();
  await expect(outline.getByText("Inspect processes")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(outline).toBeHidden();
  const lesson = page.url();
  for (const path of [lesson, "/learn", "/saved", "/account", "/courses", "/courses/linux-fundamentals"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
  }
  await page.goto("/courses");
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("combobox", { name: "Topic", exact: true }).selectOption("data");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("heading", { name: "2 courses" })).toBeVisible();
});
