import { createHmac } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { expect, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { newLearner, signIn, test } from "./helpers";

loadEnvConfig(process.cwd());
const sql = postgres(process.env.DATABASE_URL!, { max: 1, idle_timeout: 1 });
const superusers: string[] = [];
test.afterAll(async () => {
  for (const email of superusers) await sql`update users set role = 'student' where email = ${email}`;
});

/** What an authenticator app does, written separately from the app's own code. */
function authenticatorCode(secret: string) {
  const bits = Array.from(secret, (letter) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0")).join("");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)))).update(counter).digest();
  return String((digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function person(browser: Browser, extraHTTPHeaders?: Record<string, string>) {
  const context = await browser.newContext({ extraHTTPHeaders });
  const page = await context.newPage();
  return { page, email: await newLearner(page) };
}

async function superuser(page: Page) {
  const email = await newLearner(page);
  superusers.push(email);
  await sql`update users set role = 'admin' where email = ${email}`;
  return email;
}

/** Sets up an authenticator and returns the recovery codes. */
async function openOperations(page: Page) {
  await page.goto("/ops");
  await expect(page.getByRole("heading", { name: "Set up your authenticator" })).toBeVisible();
  await expect(page.getByRole("img", { name: "QR code for your authenticator app" })).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill("000000");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("That code isn’t right")).toBeVisible();
  const secret = (await page.locator(".secret").innerText()).replaceAll(" ", "");
  await page.getByLabel("Code", { exact: true }).fill(authenticatorCode(secret));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  const codes = await page.locator(".codes li").allInnerTexts();
  await page.getByRole("link", { name: "I’ve saved them" }).click();
  await expect(page.getByRole("navigation", { name: "Operations" })).toBeVisible();
  return codes;
}

test("a superuser adds an instructor and a reviewer, and a course goes from draft to published", async ({ page, browser, extraHTTPHeaders }) => {
  test.setTimeout(90_000);
  const problems: string[] = [];
  const watch = (target: Page) => target.on("console", (message) => {
    if (message.type() === "error" && /content security policy|hydrat/i.test(message.text())) problems.push(message.text());
  });
  watch(page);
  const [instructor, reviewer] = await Promise.all([person(browser, extraHTTPHeaders), person(browser, extraHTTPHeaders), superuser(page)]);
  watch(instructor.page);
  watch(reviewer.page);
  expect((await instructor.page.request.get("/studio")).status()).toBe(404);
  expect((await reviewer.page.request.get("/ops")).status()).toBe(404);

  await openOperations(page);
  const open = async (email: string) => {
    await page.goto(`/ops/people?q=${encodeURIComponent(email)}`);
    await page.getByRole("link", { name: email }).click();
  };
  page.on("dialog", (dialog) => dialog.accept());
  await open(instructor.email);
  await page.getByLabel("Role").selectOption("instructor");
  await page.getByRole("button", { name: "Save role" }).click();
  await expect(page.getByText("Role saved")).toBeVisible();
  await open(reviewer.email);
  await page.getByLabel("Publish or return courses").check();
  await page.getByRole("button", { name: "Save permissions" }).click();
  await expect(page.getByText("Permissions saved")).toBeVisible();
  await expect(page.getByLabel("See course reviews")).toBeChecked();
  await page.goto("/ops/audit");
  await expect(page.getByRole("cell", { name: "Changed staff permissions" }).first()).toBeVisible();

  const studio = instructor.page;
  studio.on("dialog", (dialog) => dialog.accept());
  const title = `Test course ${Date.now()}`;
  await studio.goto("/learn");
  await studio.getByRole("link", { name: "Studio", exact: true }).click();
  await studio.getByRole("link", { name: "New course" }).click();
  await studio.getByLabel("Title").fill(title);
  await studio.getByLabel("Summary").fill("A short summary.");
  await studio.getByRole("button", { name: "Create draft" }).click();
  await expect(studio.getByRole("heading", { name: title })).toBeVisible();
  await expect(studio.getByText("Add a description.")).toBeVisible();
  await expect(studio.getByRole("button", { name: "Submit for review" })).toBeDisabled();
  await studio.getByLabel("Description").fill("A longer description.");
  await studio.getByRole("button", { name: "Save details" }).click();
  await expect(studio.getByText("Details saved")).toBeVisible();
  await studio.getByLabel("New module").fill("Basics");
  await studio.getByRole("button", { name: "Add module" }).click();
  await studio.getByLabel("New lesson in Basics").fill("Start here");
  await studio.getByRole("button", { name: "Add lesson" }).click();
  await expect(studio.getByRole("heading", { name: "Start here" })).toBeVisible();
  await studio.getByLabel("Type").selectOption("video");
  await studio.getByLabel("Video link").fill("https://example.test/video");
  await studio.getByLabel("Content").fill("## Goals\n\n- **One** goal\n\n<img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1))");
  await studio.getByRole("button", { name: "Save lesson" }).click();
  await expect(studio.getByText("Use a YouTube or Vimeo link")).toBeVisible();
  await expect(studio.getByLabel("Content")).toHaveValue(/One/);
  await studio.getByLabel("Type").selectOption("article");
  await studio.getByLabel("Let guests read this lesson as a preview").check();
  await studio.getByRole("button", { name: "Save lesson" }).click();
  await expect(studio.getByText("Lesson saved")).toBeVisible();
  const preview = studio.getByRole("region", { name: "Saved preview" });
  await expect(preview.getByRole("heading", { name: "Goals" })).toBeVisible();
  await expect(preview.locator("img")).toHaveCount(0);
  await expect(preview.getByText("bad")).toBeVisible();
  await expect(preview.getByRole("link")).toHaveCount(0);
  await studio.getByRole("button", { name: "Add a quiz" }).click();
  await expect(studio.getByRole("heading", { name: "Quiz: Start here" })).toBeVisible();
  const quizPage = new URL(studio.url()).pathname;
  await studio.getByLabel("Question", { exact: true }).fill("What comes `first`?");
  await studio.getByLabel("Answer 1", { exact: true }).fill("This");
  await studio.getByLabel("Answer 2", { exact: true }).fill("This");
  await studio.getByLabel("Answer 2 is correct").check();
  await studio.getByRole("button", { name: "Add question" }).click();
  await expect(studio.getByText("Each answer must be different.")).toBeVisible();
  await studio.getByLabel("Answer 2", { exact: true }).fill("That one");
  await studio.getByRole("button", { name: "Add question" }).click();
  await expect(studio.getByText("Correct: That one")).toBeVisible();
  await expect(studio.getByRole("region", { name: "New question" }).getByLabel("Question", { exact: true })).toHaveValue("");
  await studio.getByLabel("Attempts").fill("2");
  await studio.getByRole("button", { name: "Save rules" }).click();
  await expect(studio.getByText("Rules saved")).toBeVisible();
  await studio.setViewportSize({ width: 320, height: 720 });
  expect(await studio.evaluate(() => document.documentElement.scrollWidth), quizPage).toBe(320);
  await studio.setViewportSize({ width: 1280, height: 720 });
  await studio.getByRole("link", { name: "Start here" }).click();
  await studio.getByRole("link", { name: title }).click();
  await studio.getByRole("button", { name: "Submit for review" }).click();
  await expect(studio.getByText("A reviewer is checking this version.")).toBeVisible();
  const editor = studio.url();

  const review = reviewer.page;
  review.on("dialog", (dialog) => dialog.accept());
  await openOperations(review);
  await expect(review.getByRole("link", { name: "People" })).toHaveCount(0);
  expect((await review.request.get("/ops/people")).status()).toBe(404);
  await review.getByRole("link", { name: title }).click();
  await review.getByText("Start here").click();
  await expect(review.getByRole("heading", { name: "Goals" })).toBeVisible();
  await expect(review.getByText("That one (correct)")).toBeVisible();
  await review.getByLabel("Feedback for the instructor").fill("Add a second goal.");
  await review.getByRole("button", { name: "Return to instructor" }).click();
  await expect(review.getByRole("heading", { name: "Course reviews" })).toBeVisible();

  await studio.goto(editor);
  await expect(studio.getByText("Add a second goal.")).toBeVisible();
  await studio.getByRole("button", { name: "Submit for review" }).click();
  await expect(studio.getByText("A reviewer is checking this version.")).toBeVisible();
  await review.goto("/ops/reviews");
  await review.getByRole("link", { name: title }).click();
  await review.getByRole("button", { name: "Publish course" }).click();
  await expect(review.getByRole("heading", { name: "Course reviews" })).toBeVisible();

  await studio.goto(editor);
  await studio.getByRole("link", { name: "View live course" }).click();
  await expect(studio.getByRole("heading", { name: title })).toBeVisible();
  await studio.goto(editor);
  await studio.getByRole("button", { name: "Start a revision" }).click();
  await expect(studio.getByRole("heading", { name: "Curriculum" })).toBeVisible();

  await studio.setViewportSize({ width: 320, height: 720 });
  const lesson = await studio.getByRole("link", { name: "Start here" }).getAttribute("href");
  for (const path of ["/studio", "/studio/new", editor, lesson!, `${editor}/preview`]) {
    await studio.goto(path);
    expect(await studio.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
  }
  await studio.goto(editor);
  await studio.getByRole("button", { name: "Delete revision" }).click();
  await studio.getByRole("button", { name: "Archive course" }).click();
  await expect(studio.getByText("Archived", { exact: false }).first()).toBeVisible();
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of ["/ops/reviews", "/ops/people", "/ops/audit"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
  }
  expect(problems).toEqual([]);
});

test("each new sign-in needs a second factor before Operations opens", async ({ page, browser, extraHTTPHeaders }) => {
  const email = await superuser(page);
  const codes = await openOperations(page);
  const other = await (await browser.newContext({ extraHTTPHeaders })).newPage();
  await other.goto("/sign-in?next=%2Fops%2Fpeople");
  await signIn(other, email);
  await expect(other.getByRole("heading", { name: "Verify it’s you" })).toBeVisible();
  await expect(other.locator(".secret")).toHaveCount(0);
  await other.getByLabel("Code", { exact: true }).fill(codes[0]);
  await other.getByRole("button", { name: "Verify" }).click();
  await expect(other.getByRole("navigation", { name: "Operations" })).toBeVisible();
});

test("a superuser revokes a certificate and it stops verifying", async ({ page, browser, extraHTTPHeaders }) => {
  const learner = await person(browser, extraHTTPHeaders);
  await learner.page.goto("/courses/linux-fundamentals");
  await learner.page.getByRole("button", { name: "Enroll for free" }).click();
  for (const next of ["Compose commands", "Inspect processes", "Read file permissions"]) {
    await learner.page.getByRole("button", { name: "Complete and continue" }).click();
    await expect(learner.page.getByRole("heading", { level: 1 })).toHaveText(next);
  }
  await learner.page.getByRole("button", { name: "Complete and continue" }).click();
  await learner.page.getByRole("link", { name: "Get your certificate" }).click();
  await learner.page.getByRole("button", { name: "Get certificate for Linux Fundamentals" }).click();
  await learner.page.getByRole("link", { name: "Public page for Linux Fundamentals" }).click();
  await expect(learner.page.getByRole("heading", { name: "Valid certificate" })).toBeVisible();

  await superuser(page);
  await openOperations(page);
  await page.goto(`/ops/certificates?q=${encodeURIComponent(learner.email)}`);
  await page.locator("td a").click();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Reason").fill("Issued by mistake");
  await page.getByRole("button", { name: "Revoke certificate" }).click();
  await expect(page.getByRole("button", { name: "Restore certificate" })).toBeVisible();
  await learner.page.reload();
  await expect(learner.page.getByRole("heading", { name: "No longer valid" })).toBeVisible();
  await expect(learner.page.getByText("Test Learner")).toHaveCount(0);
  await learner.page.goto("/certificates");
  await expect(learner.page.getByText("This certificate was revoked.")).toBeVisible();
  await page.goto("/ops/audit");
  await expect(page.getByText(/Issued by mistake/).first()).toBeVisible();
});

test("a deactivated account is signed out at once and can't sign in until reactivated", async ({ page, browser, extraHTTPHeaders }) => {
  const learner = await person(browser, extraHTTPHeaders);
  await superuser(page);
  await openOperations(page);
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(`/ops/people?q=${encodeURIComponent(learner.email)}`);
  await page.getByRole("link", { name: learner.email }).click();
  await page.getByLabel("Reason").fill("Reported spam");
  await page.getByRole("button", { name: "Deactivate account" }).click();
  await expect(page.getByRole("button", { name: "Reactivate account" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Reported spam" })).toBeVisible();

  await learner.page.goto("/learn");
  await expect(learner.page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signIn(learner.page, learner.email);
  await expect(learner.page.locator(".form-message--error")).toContainText("may be deactivated");
  await page.getByLabel("Reason").fill("Mistake");
  await page.getByRole("button", { name: "Reactivate account" }).click();
  await expect(page.getByRole("button", { name: "Deactivate account" })).toBeVisible();
  await learner.page.goto("/sign-in?next=%2Flearn");
  await signIn(learner.page, learner.email);
  await learner.page.waitForURL("**/learn");

  await page.goto("/ops/audit");
  await page.getByLabel("Email or course address").fill(learner.email);
  await page.getByLabel("Action").selectOption("person.deactivated");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("1 event", { exact: true })).toBeVisible();
  await page.goto("/ops/audit?from=2026-02-31&action=constructor&page=9e9");
  await expect(page.getByRole("heading", { name: "Audit history" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of [page.url(), `/ops/people?q=${encodeURIComponent(learner.email)}`]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
  }
});

test("only a course's owner sees its reports and learner export", async ({ page, browser, extraHTTPHeaders }) => {
  const [owner, other] = await Promise.all([person(browser, extraHTTPHeaders), person(browser, extraHTTPHeaders), newLearner(page, "/courses/container-workflows")]);
  await sql`update users set role = 'instructor' where email in (${owner.email}, ${other.email})`;
  const [course] = await sql`update courses set owner_id = (select id from users where email = ${owner.email}) where slug = 'container-workflows' returning id`;
  await page.getByRole("button", { name: "Enroll for free" }).click();
  await page.getByRole("button", { name: "Complete and continue" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Set up a development container");

  const reports = `/studio/${course.id}/reports`;
  await owner.page.goto(`/studio/${course.id}`);
  await owner.page.getByRole("link", { name: "Reports" }).click();
  await expect(owner.page.getByRole("heading", { name: "Lessons finished" })).toBeVisible();
  await expect(owner.page.getByRole("cell", { name: "1 of 4" }).first()).toBeVisible();
  const [download] = await Promise.all([owner.page.waitForEvent("download"), owner.page.getByRole("link", { name: "Download CSV" }).click()]);
  expect(download.suggestedFilename()).toBe("container-workflows-learners.csv");
  const csv = await owner.page.request.get(`${reports}/learners.csv`);
  expect(csv.headers()["cache-control"]).toBe("private, no-store");
  expect(await csv.text()).toMatch(/"Test Learner",1,"In progress",1,4,/);
  expect(await csv.text()).not.toContain("@");
  await owner.page.setViewportSize({ width: 320, height: 720 });
  await owner.page.reload();
  expect(await owner.page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  for (const path of [reports, `${reports}/learners.csv`]) {
    expect((await other.page.request.get(path)).status(), path).toBe(404);
    expect((await page.request.get(path)).status(), path).toBe(404);
  }
});
