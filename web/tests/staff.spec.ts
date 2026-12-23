import { createHmac, randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { expect, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { confirm, emailLink, fitsPhones, newMember, signIn, test } from "./helpers";

loadEnvConfig(process.cwd());
const sql = postgres(process.env.DATABASE_URL!, { max: 1, idle_timeout: 1 });
const superusers: string[] = [];
test.afterAll(async () => {
  for (const email of superusers) await sql`update users set role = 'member' where email = ${email}`;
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
  return { page, email: await newMember(page) };
}

async function superuser(page: Page) {
  const email = await newMember(page);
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

/** An author with one article ready to submit. */
async function writer(browser: Browser, headers?: Record<string, string>) {
  const { page, email } = await person(browser, headers);
  const handle = `m-${randomUUID().slice(0, 18)}`;
  const title = `Moderated ${handle.slice(2, 10)}`;
  await sql`insert into author_profiles (user_id, handle, public_name) select id, ${handle}, ${`Writer ${handle}`} from users where email = ${email}`;
  const [{ id }] = await sql`insert into articles (author_id, slug) select id, ${handle} from users where email = ${email} returning id`;
  const [{ id: version }] = await sql`insert into article_versions (article_id, number, topic_id, title, summary) select ${id}, 1, id, ${title}, 'How it works.' from topics where slug = 'databases' returning id`;
  await sql`insert into article_sections (version_id, slug, title, position, body) values (${version}, 'basics', 'Basics', 1, ${"First line.\n\nSecond line."})`;
  return { page, email, handle, title, id: id as string };
}

const fits = async (page: Page, path: string) => {
  await page.goto(path);
  await fitsPhones(page);
};

test("an article is returned, changed, approved, reported and taken down everywhere at once", async ({ page, browser, request, extraHTTPHeaders }) => {
  test.setTimeout(90_000);
  const problems: string[] = [];
  const watch = (target: Page) => target.on("console", (message) => {
    if (message.type() === "error" && /content security policy|hydrat/i.test(message.text())) problems.push(message.text());
  });
  const [author, reviewer, reader] = await Promise.all([writer(browser, extraHTTPHeaders), person(browser, extraHTTPHeaders), person(browser, extraHTTPHeaders), superuser(page)]);
  for (const target of [page, author.page, reviewer.page, reader.page]) watch(target);
  expect((await reviewer.page.request.get("/ops")).status()).toBe(404);

  // A superuser makes someone a reviewer.
  await openOperations(page);
  await page.goto(`/ops/people?q=${encodeURIComponent(reviewer.email)}`);
  await page.getByRole("link", { name: reviewer.email }).click();
  await page.getByLabel("Publish or return articles").check();
  await page.getByRole("button", { name: "Save permissions" }).click();
  await confirm(page, "Save permissions");
  await expect(page.getByText("Permissions saved")).toBeVisible();
  await expect(page.getByLabel("See articles waiting for review")).toBeChecked();

  const edit = `/write/${author.id}`;
  await author.page.goto(edit);
  await author.page.getByRole("button", { name: "Submit for review" }).click();
  await expect(author.page.getByRole("heading", { name: "In review" })).toBeVisible();

  const review = reviewer.page;
  await openOperations(review);
  await expect(review.getByRole("link", { name: "People" })).toHaveCount(0);
  for (const path of ["/ops/people", "/ops/reports", "/ops/topics", `/ops/articles/${author.id}`]) expect((await review.request.get(path)).status(), path).toBe(404);
  await review.getByRole("link", { name: author.title }).click();
  await expect(review.getByRole("heading", { name: "What changed" })).toHaveCount(0);
  await expect(review.getByText("Second line.")).toBeVisible();
  await review.getByLabel("Feedback for the author").fill("Explain the second line.");
  await expect(review.getByText("Your text is kept in this browser.")).toBeVisible();
  // Closing the tab keeps the feedback, and leaving doesn't ask.
  const reviewPath = new URL(review.url()).pathname;
  await review.getByRole("link", { name: "Reviews", exact: true }).last().click();
  await expect(review.getByRole("heading", { name: "Reviews", level: 1 })).toBeVisible();
  const again = await review.context().newPage();
  await again.goto(reviewPath);
  await expect(again.getByLabel("Feedback for the author")).toHaveValue("Explain the second line.");
  // Publishing would drop it, so that asks.
  await again.getByRole("button", { name: "Publish article" }).click();
  await expect(again.getByRole("alertdialog")).toContainText("unsaved changes");
  await again.close();
  await review.getByRole("link", { name: author.title }).click();
  await expect(review.getByLabel("Feedback for the author")).toHaveValue("Explain the second line.");
  await review.getByRole("button", { name: "Return to author" }).click();
  await expect(review.getByText(`“${author.title}” is back with`)).toBeVisible();
  const drafts = () => review.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("skillstudio-draft:")).length);
  await expect.poll(drafts).toBe(0);

  await author.page.goto(await emailLink(author.email, "Your SkillStudio article needs changes"));
  await expect(author.page.getByText("Explain the second line.")).toBeVisible();
  await author.page.getByRole("link", { name: "Basics" }).click();
  await author.page.getByRole("textbox", { name: "Text", exact: true }).fill("First line.\n\nSecond line, explained.");
  await expect(author.page.locator(".writing-status")).toContainText("Saved");
  await author.page.goto(edit);
  await author.page.getByRole("button", { name: "Submit for review" }).click();
  await expect(author.page.getByRole("heading", { name: "In review" })).toBeVisible();

  await review.goto("/ops/reviews");
  await review.getByRole("link", { name: author.title }).click();
  const changes = review.getByRole("region", { name: "What changed since it was returned" });
  await expect(changes.locator(".change-line--removed")).toHaveText(/Removed: Second line\.\s*$/);
  await expect(changes.locator(".change-line--added")).toHaveText(/Added: Second line, explained\.\s*$/);
  await fits(review, new URL(review.url()).pathname);
  await review.getByRole("button", { name: "Publish article" }).click();
  await confirm(review, "Publish article");
  await expect(review.getByText(`“${author.title}” is published.`)).toBeVisible();
  await author.page.goto(await emailLink(author.email, "Your SkillStudio article is live"));
  await expect(author.page.getByRole("heading", { level: 1 })).toContainText(author.title);

  // Everywhere a removed article has to disappear from.
  const places = ["/articles?q=" + author.handle, "/", "/feed.xml", "/sitemap.xml"];
  const shown = async (path: string) => (await (await request.get(path)).text()).includes(`/articles/${author.handle}`);
  const pages = [`/articles/${author.handle}`, `/articles/${author.handle}/opengraph-image`, `/authors/${author.handle}`];
  for (const path of places) expect(await shown(path), path).toBe(true);
  for (const path of pages) expect((await request.get(path)).status(), path).toBe(200);

  await reader.page.goto(`/articles/${author.handle}`);
  await reader.page.getByRole("link", { name: "Report this article" }).click();
  await reader.page.getByLabel("What’s wrong?").selectOption("copied");
  await reader.page.getByLabel("Details").fill("Copied from a book.");
  await reader.page.getByRole("button", { name: "Send report" }).click();
  await expect(reader.page.getByText("Our staff will read your report.")).toBeVisible();

  await page.goto("/ops/reports");
  await page.getByRole("table", { name: "Reported articles" }).or(page.getByRole("region", { name: "Reported articles" })).getByRole("link", { name: author.title }).click();
  await expect(page.getByText("Copied from a book.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Operations" }).getByRole("link", { name: "Reports" })).toHaveAttribute("aria-current", "true");
  await page.getByLabel("Reason", { exact: true }).fill("Copied work isn’t allowed.");
  await page.getByRole("button", { name: "Remove article" }).click();
  await confirm(page, "Remove article");
  await expect(page.getByRole("button", { name: "Restore article" })).toBeVisible();
  for (const path of places) expect(await shown(path), path).toBe(false);
  for (const path of [...pages, `/report/${author.handle}`]) expect((await reader.page.request.get(path)).status(), path).toBe(404);
  await author.page.goto(await emailLink(author.email, "Your SkillStudio article was removed"));
  await expect(author.page.getByText("Copied work isn’t allowed.")).toBeVisible();

  await page.getByLabel("Publishing rights").selectOption("blocked");
  await page.getByRole("button", { name: "Save publishing rights" }).click();
  await confirm(page, "Save publishing rights");
  await expect(page.getByText("Publishing rights saved")).toBeVisible();
  await author.page.goto("/write");
  await expect(author.page.getByText("Our staff have stopped this account from publishing.")).toBeVisible();
  await page.goto(`/ops/audit?q=${author.handle}`);
  await expect(page.getByRole("cell", { name: "Removed an article" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Copied work isn’t allowed." })).toBeVisible();
  const [{ id: authorId }] = await sql`select id from users where email = ${author.email}`;
  for (const path of ["/ops/reviews", `/ops/reports?q=${author.handle}`, `/ops/articles/${author.id}`, "/ops/topics", "/ops/people", `/ops/people/${authorId}`, "/ops/audit"]) await fits(page, path);
  expect(problems).toEqual([]);
});

test("staff add, rename, move and retire topics", async ({ page, browser, extraHTTPHeaders }) => {
  const { page: author } = await writer(browser, extraHTTPHeaders);
  await superuser(page);
  await openOperations(page);
  await page.goto("/ops/topics");
  const name = `Topic ${randomUUID().slice(0, 8)}`;
  await page.getByLabel("New topic").fill(name);
  await page.getByRole("button", { name: "Add topic" }).click();
  await page.getByText(`Edit ${name}`).click();
  await page.getByLabel(`Name of ${name}`).fill(`${name} renamed`);
  await page.getByRole("button", { name: `Rename ${name}` }).click();
  await expect(page.getByLabel(`Name of ${name} renamed`)).toBeVisible();
  await page.getByRole("button", { name: `Move ${name} renamed up` }).click();
  await expect(page.getByRole("button", { name: `Move ${name} renamed down` })).toBeEnabled();
  await author.goto("/write/new");
  await expect(author.getByRole("option", { name: `${name} renamed` })).toHaveCount(1);
  await page.getByRole("button", { name: `Retire ${name} renamed` }).click();
  await expect(page.getByRole("button", { name: `Bring back ${name} renamed` })).toBeVisible();
  await author.reload();
  await expect(author.getByRole("option", { name: `${name} renamed` })).toHaveCount(0);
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

test("a deactivated account is signed out at once and can't sign in until reactivated", async ({ page, browser, extraHTTPHeaders }) => {
  const member = await person(browser, extraHTTPHeaders);
  await superuser(page);
  await openOperations(page);
  await page.goto(`/ops/people?q=${encodeURIComponent(member.email)}`);
  await page.getByRole("link", { name: member.email }).click();
  await page.getByLabel("Reason").fill("Reported spam");
  await page.getByRole("button", { name: "Deactivate account" }).click();
  await confirm(page, "Deactivate account");
  await expect(page.getByRole("button", { name: "Reactivate account" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Reported spam" })).toBeVisible();

  await member.page.goto("/library");
  await expect(member.page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signIn(member.page, member.email);
  await expect(member.page.locator(".form-message--error")).toContainText("may be deactivated");
  await page.getByLabel("Reason").fill("Mistake");
  await page.getByRole("button", { name: "Reactivate account" }).click();
  await confirm(page, "Reactivate account");
  await expect(page.getByRole("button", { name: "Deactivate account" })).toBeVisible();
  await member.page.goto("/sign-in?next=%2Flibrary");
  await signIn(member.page, member.email);
  await member.page.waitForURL("**/library");

  await page.goto("/ops/audit");
  await page.getByLabel("Email or article address").fill(member.email);
  await page.getByLabel("Action").selectOption("person.deactivated");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("1 event", { exact: true })).toBeVisible();
  await page.goto("/ops/audit?from=2026-02-31&action=constructor&page=9e9");
  await expect(page.getByRole("heading", { name: "Audit history" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of [page.url(), `/ops/people?q=${encodeURIComponent(member.email)}`]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
  }
});
