import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { emailLink, newMember, password, signIn, signUp, test } from "./helpers";

test("a new person registers from an article, verifies, and comes back to it", async ({ page }) => {
  await page.goto("/articles/reading-a-query-plan");
  await page.getByRole("link", { name: "Sign in to save" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  const email = `${randomUUID()}@example.test`;
  await signUp(page, `typo-${email}`);
  await page.getByRole("button", { name: "Use a different email" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Test Member");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await signUp(page, email);

  await page.goto("/sign-in?next=%2Farticles%2Freading-a-query-plan");
  await signIn(page, email);
  await expect(page.getByText("Verify your email before signing in.")).toBeVisible();

  await page.goto(await emailLink(email, "Verify your SkillStudio email"));
  await signIn(page, email);
  await page.waitForURL("**/articles/reading-a-query-plan");
  await expect(page.getByRole("button", { name: "Save Reading a PostgreSQL" })).toBeVisible();
});

test("guests are sent to sign in from every private page", async ({ request }) => {
  for (const path of ["/library", "/account", "/write/new", "/ops", "/ops/reports", "/report/reading-a-query-plan"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toContain("/sign-in");
  }
  // Writing explains itself before it asks for an account.
  expect(await (await request.get("/write")).text()).toContain("Teach something you know");
  for (const path of ["/courses", "/learn", "/studio", "/certificates", "/verify"]) expect((await request.get(path)).status(), path).toBe(404);
});

test("a reset link signs out other devices and works once", async ({ page, browser, extraHTTPHeaders }) => {
  const email = await newMember(page);
  const other = await browser.newContext({ extraHTTPHeaders });
  const phone = await other.newPage();
  await phone.goto("/forgot-password");
  await phone.getByLabel("Email").fill(email);
  await phone.getByRole("button", { name: "Send reset link" }).click();
  await expect(phone.getByText("If that address has an account")).toBeVisible();
  const link = await emailLink(email, "Reset your SkillStudio password");
  await phone.goto(link);
  await phone.getByLabel("New password", { exact: true }).fill("a-different-password-2");
  await phone.getByRole("button", { name: "Save new password" }).click();
  await expect(phone.getByText("Password changed. Sign in with your new password.")).toBeVisible();

  await page.goto("/library");
  await expect(page).toHaveURL(/\/sign-in/);
  await signIn(page, email);
  await expect(page.getByText("That email and password don’t match.")).toBeVisible();
  await phone.goto(link);
  await expect(phone.getByRole("heading", { name: "Link expired" })).toBeVisible();
  await signIn(page, email, "a-different-password-2");
  await page.waitForURL("**/library");
  await other.close();
});

test("account settings change the name and password, then sign out", async ({ page }) => {
  await newMember(page, "/account");
  await page.getByLabel("Name", { exact: true }).fill("Renamed Member");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name saved")).toBeVisible();
  await page.getByLabel("Current password", { exact: true }).fill("wrong-password-0");
  await page.getByLabel("New password", { exact: true }).fill("a-different-password-2");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your current password isn’t right.")).toBeVisible();
  await page.getByLabel("Current password", { exact: true }).fill(password);
  await page.getByLabel("New password", { exact: true }).fill("a-different-password-2");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount$/);
});

test("return links stay in the app and private pages aren't cached", async ({ page }) => {
  const email = await newMember(page);
  const private_ = await page.request.get("/library");
  expect(private_.headers()["cache-control"]).toContain("no-store");
  expect(private_.headers()["content-security-policy"]).toContain("'strict-dynamic'");
  await page.context().clearCookies();
  await page.goto("/sign-in?next=https%3A%2F%2Fevil.test");
  await signIn(page, email);
  await page.waitForURL("http://127.0.0.1:3100/library");
});

test("private pages and filters fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await newMember(page);
  for (const path of ["/library", "/account", "/write", "/report/reading-a-query-plan", "/rules", "/terms", "/privacy", "/articles"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
  }
  await page.getByRole("combobox", { name: "Topic", exact: true }).selectOption("system-design");
  await expect(page).toHaveURL(/topic=system-design/);
  await expect(page.getByRole("main").getByRole("link", { name: "System design from scratch" })).toBeVisible();
});
