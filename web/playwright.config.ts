import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL, trace: "retain-on-failure", ...devices["Desktop Chrome"] },
  projects: [
    { name: "chromium" },
    // Browsers differ in what they block, draw and undo, so writing and reading articles is checked in all three.
    { name: "firefox", testMatch: ["content.spec.ts", "read.spec.ts", "write.spec.ts"], use: devices["Desktop Firefox"] },
    { name: "webkit", testMatch: ["content.spec.ts", "read.spec.ts", "write.spec.ts"], use: devices["Desktop Safari"] },
  ],
  webServer: {
    command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    timeout: 60_000,
    env: {
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: "local-browser-tests-only-not-a-real-secret",
      EMAIL_OUTBOX: ".outbox",
      IMAGE_FOLDER: ".images",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
    },
  },
});
