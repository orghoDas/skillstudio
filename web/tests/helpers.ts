import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { expect, test as base, type Page } from "@playwright/test";

const outbox = ".outbox";
export const password = "learn-by-building-1";

// Each test gets its own client address, so sign-in limits don't leak between tests.
export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => {
    const id = randomUUID();
    await use({ "x-forwarded-for": `2001:db8:${id.slice(0, 4)}:${id.slice(4, 8)}::1` });
  },
});

export async function emailLink(to: string, subject: string) {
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

export async function signUp(page: Page, email: string) {
  await page.getByLabel("Name", { exact: true }).fill("Test Learner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
}

export async function signIn(page: Page, email: string, secret = password) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function newLearner(page: Page, next = "/learn") {
  const email = `${randomUUID()}@example.test`;
  await page.goto(`/sign-up?next=${encodeURIComponent(next)}`);
  await signUp(page, email);
  await page.goto(await emailLink(email, "Verify your SkillStudio email"));
  await expect(page.getByText("Email verified. Sign in to continue.")).toBeVisible();
  await signIn(page, email);
  await page.waitForURL(`**${next}`);
  return email;
}
