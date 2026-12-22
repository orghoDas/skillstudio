import { loadEnvConfig } from "@next/env";
import { expect } from "@playwright/test";
import postgres from "postgres";
import { newLearner, test } from "./helpers";

loadEnvConfig(process.cwd());

test("a learner fails and passes a quiz, then a timed exam finishes the course", async ({ page }) => {
  test.setTimeout(60_000);
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /content security policy|hydrat/i.test(message.text())) problems.push(message.text());
  });
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth), page.url()).toBe(320);
  await page.setViewportSize({ width: 320, height: 720 });
  const email = await newLearner(page, "/courses/interface-systems");
  await expect(page.getByText("Includes 2 modules, 4 lessons, 1 quiz and a final exam.")).toBeVisible();
  await page.getByRole("button", { name: "Enroll for free" }).click();
  for (const next of ["Design for contrast", "Structure flexible variants"]) {
    await page.getByRole("button", { name: "Complete and continue" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(next);
  }
  await expect(page.getByRole("button", { name: "Complete and continue" })).toHaveCount(0);
  await page.getByRole("link", { name: "Take the quiz to continue" }).click();
  await expect(page.getByText("2 questions. You need 70% to pass.")).toBeVisible();
  await fits();
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByLabel("Whenever a page looks different").check();
  await expect(page.getByText("1 of 2 answered")).toBeVisible();
  await expect(page.getByText("Answers saved")).toBeVisible();
  await fits();
  expect(await (await page.request.get(page.url())).text()).not.toContain("survives a redesign");
  await page.reload();
  await expect(page.getByLabel("Whenever a page looks different")).toBeChecked();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("1 question has no answer. Submit anyway?");
    void dialog.accept();
  });
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByRole("heading", { name: "Not passed yet" })).toBeVisible();
  await expect(page.getByText("0 of 2 correct.")).toBeVisible();
  await expect(page.getByText("Correct answers appear once you pass")).toBeVisible();

  await page.getByRole("link", { name: "Try again" }).click();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByLabel('variant="primary"').check();
  await page.getByLabel("When the same need appears").check();
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByRole("heading", { name: "You passed" })).toBeVisible();
  await expect(page.getByText("A name for the purpose survives a redesign.")).toBeVisible();
  await fits();

  await page.getByRole("link", { name: "Continue the course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Document components with examples");
  await page.getByRole("button", { name: "Complete and continue" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Final exam");
  await expect(page.getByText("3 attempts left.")).toBeVisible();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("timer")).toHaveText(/^(10:00|9:5\d)$/);

  // When time runs out, the page submits what was chosen.
  await page.getByLabel("Repeated pixel values").check();
  await expect(page.getByText("Answers saved")).toBeVisible();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  await sql`update assessment_attempts set deadline = now() + interval '3 seconds' where submitted_at is null
    and enrollment_id in (select e.id from enrollments e join users u on u.id = e.user_id where u.email = ${email})`;
  await sql.end();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Not passed yet" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("1 of 2 correct.")).toBeVisible();
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByText("2 attempts left.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByLabel("Repeated pixel values").check();

  // A dropped connection keeps retrying until the answer is saved.
  await page.context().setOffline(true);
  await page.getByLabel("4.5:1").check();
  await expect(page.getByText("Not saved yet. Trying again…")).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText("Answers saved")).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByRole("heading", { name: "You passed" })).toBeVisible();
  await page.getByRole("link", { name: "Back to my learning" }).click();
  await expect(page.getByText("You finished Interface Systems.")).toBeVisible();
  expect(problems).toEqual([]);
});
