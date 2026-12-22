import { randomUUID } from "node:crypto";
import { expect, type Locator } from "@playwright/test";
import { emailLink, password, test } from "./helpers";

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
