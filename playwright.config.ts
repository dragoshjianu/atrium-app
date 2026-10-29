import { defineConfig, devices } from "@playwright/test";

// End to end on the local stack (docs/app.md, E14, L10, L11): Chromium only, one worker, serial specs in
// e2e/. `npm run e2e` runs after `npm run build`; the web server is `npm run start`. The local stack must
// be running (Mailpit on 54324). Each run creates its own client and accounts; no db reset.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: "list",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run start",
    url: "http://127.0.0.1:3000/sign-in",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
