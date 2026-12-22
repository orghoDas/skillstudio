import { expect } from "@playwright/test";
import { newLearner, test } from "./helpers";

test("a learner gets a certificate, downloads it, and anyone can verify it", async ({ page, browser, extraHTTPHeaders }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await newLearner(page, "/courses/accessible-ui");
  await page.goto("/certificates");
  await expect(page.getByText("Finish a course to get its certificate.")).toBeVisible();
  await page.goto("/courses/accessible-ui");
  await page.getByRole("button", { name: "Enroll for free" }).click();
  for (const next of ["Manage keyboard focus", "Read a page with assistive tech", "Check layout at zoom"]) {
    await page.getByRole("button", { name: "Complete and continue" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(next);
  }
  await page.getByRole("button", { name: "Complete and continue" }).click();
  await page.getByRole("link", { name: "Get your certificate" }).click();
  await expect(page.getByText("A new certificate shows the name Test Learner")).toBeVisible();
  await page.getByRole("button", { name: "Get certificate for Accessible UI Patterns" }).click();
  const link = page.getByRole("link", { name: "Download PDF for Accessible UI Patterns" });
  await expect(link).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const pdf = (await link.getAttribute("href"))!;
  const file = await page.request.get(pdf);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  expect(file.headers()["cache-control"]).toBe("private, no-store");
  expect((await file.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await page.getByRole("link", { name: "Public page for Accessible UI Patterns" }).click();
  await expect(page.getByRole("heading", { name: "Valid certificate" })).toBeVisible();
  const code = await page.locator(".secret").innerText();

  const guest = await (await browser.newContext({ extraHTTPHeaders, viewport: { width: 320, height: 720 } })).newPage();
  expect((await guest.request.get(pdf, { maxRedirects: 0 })).status()).toBe(307);
  await guest.goto("/");
  await guest.getByRole("link", { name: "Verify a certificate" }).click();
  await guest.getByLabel("Certificate code").fill("nope");
  await guest.getByRole("button", { name: "Verify" }).click();
  await expect(guest.getByText("Codes have 16 letters and numbers.")).toBeVisible();
  await guest.getByLabel("Certificate code").fill(code.toLowerCase());
  await guest.getByRole("button", { name: "Verify" }).click();
  await expect(guest.getByText("Test Learner")).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Accessible UI Patterns" })).toBeVisible();
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await guest.goto("/verify/0000000000000000");
  await expect(guest.getByRole("heading", { name: "No match" })).toBeVisible();
  await newLearner(guest);
  expect((await guest.request.get(pdf)).status()).toBe(404);
});
