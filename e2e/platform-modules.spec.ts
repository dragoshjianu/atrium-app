import { expect, test, type Locator, type Page } from "@playwright/test";

import { openClient, seedPassword, signIn } from "./helpers";

// Sprint 5 task 4 (docs/app.md, W8 to W12): "Modules and features" on /platform/clients/[clientId], end to end on the
// local stack, on a client the run creates; unique addresses per run (L10). The registry of features is empty, so the
// feature path runs only where E2E_PLATFORM_FEATURE names the label of a feature with toggle_level platform, added by
// direct SQL in the Claude workspace (R3); elsewhere the same test checks the empty state (W12).
const RUN = Date.now().toString(36);
const address = (role: string) => `e2e+${RUN}-${role}@atrium.test`;
const CLIENT = `E2E ${RUN} modules`;
const PLATFORM_ADMIN = "platform-admin@atrium.test";
const FEATURE = process.env.E2E_PLATFORM_FEATURE;
// client_module_states: the mandatory module first, then by label (W4).
const MODULES = [
  "Visitors",
  "Compliance",
  "Emergency Response",
  "HSE",
  "Permanent Contractors",
  "Security Management",
  "Workforce",
];
const UTC = /(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) UTC/g;

test.describe.configure({ mode: "serial" });

const modules = (page: Page) => page.getByRole("table", { name: "Modules" });
const features = (page: Page) => page.getByRole("table", { name: "Features" });
const row = (table: Locator, name: string) =>
  table.getByRole("row").filter({ has: table.page().getByRole("cell", { name, exact: true }) });
const badge = (scope: Locator) => scope.locator('[data-slot="badge"]');

// The times a state cell shows, in order: since, then the deadline if any (W10).
async function times(cell: Locator): Promise<string[]> {
  return [...(await cell.innerText()).matchAll(UTC)].map((m) => m[1]);
}

// A time of the form YYYY-MM-DD HH:MM in UTC, some days later.
function daysLater(time: string, days: number): string {
  const iso = new Date(new Date(`${time.replace(" ", "T")}:00Z`).getTime() + days * 86_400_000).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

let deactivatedAt = "";

async function openTheClient(page: Page) {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await openClient(page, CLIENT);
}

test("W8: a new client shows the seven modules, Visitors first and always active, the others inactive", async ({
  page,
}) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await page.goto("/platform/clients/new");
  await page.getByLabel("Client name").fill(CLIENT);
  await page.getByLabel("Client-admin name").fill("E2E client admin");
  await page.getByLabel("Client-admin email").fill(address("ca"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page).toHaveURL(/\/platform\/clients\?done=created$/);
  await openClient(page, CLIENT);

  await expect(page.getByRole("heading", { level: 2, name: "Modules and features" })).toBeVisible();
  const table = modules(page);
  await expect(table.locator("tbody tr td:first-child")).toHaveText(MODULES);
  const visitors = row(table, "Visitors");
  await expect(badge(visitors)).toHaveText("Always active");
  await expect(visitors.getByRole("button")).toHaveCount(0);
  for (const name of MODULES.slice(1)) {
    await expect(badge(row(table, name))).toHaveText("Inactive");
    await expect(row(table, name).getByRole("button", { name: "Activate", exact: true })).toBeVisible();
  }
  await expect(table).not.toContainText("Since");
  await expect(table.getByRole("button", { name: "Deactivate", exact: true })).toHaveCount(0);
});

test("W8, W10: HSE is activated without a confirmation and shows since when, in UTC", async ({ page }) => {
  await openTheClient(page);
  await row(modules(page), "HSE").getByRole("button", { name: "Activate", exact: true }).click();
  await expect(page).toHaveURL(/\/platform\/clients\/[0-9a-f-]{36}\?done=moduleActivated$/);
  await expect(page.getByText("The module was activated.")).toBeVisible();

  const hse = row(modules(page), "HSE");
  await expect(badge(hse)).toHaveText("Active");
  await expect(hse.getByRole("cell").nth(1)).toContainText(/^Active\s*Since \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/);
  await expect(hse.getByRole("button", { name: "Deactivate", exact: true })).toBeVisible();
  await expect(modules(page).getByRole("button", { name: "Activate", exact: true })).toHaveCount(5);
  await expect(row(modules(page), "Visitors").getByRole("button")).toHaveCount(0);
});

test("W9, W10: HSE is deactivated through the dialog, its data deleted 30 days later", async ({ page }) => {
  await openTheClient(page);
  await row(modules(page), "HSE").getByRole("button", { name: "Deactivate", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Deactivate HSE?");
  await expect(dialog).toContainText(
    "The data of HSE will be hidden from the sites of this client and kept for 30 days, then deleted for good.",
  );
  await expect(dialog).toContainText("Activating the module again within the 30 days restores it.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(badge(row(modules(page), "HSE"))).toHaveText("Active");

  await row(modules(page), "HSE").getByRole("button", { name: "Deactivate", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(page).toHaveURL(/\/platform\/clients\/[0-9a-f-]{36}\?done=moduleDeactivated$/);
  await expect(page.getByText("The module was deactivated.")).toBeVisible();

  const hse = row(modules(page), "HSE");
  await expect(badge(hse)).toHaveText("Inactive");
  const cell = hse.getByRole("cell").nth(1);
  await expect(cell).toContainText(/Since \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/);
  await expect(cell).toContainText(/Data deleted after \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/);
  const [since, deadline] = await times(cell);
  expect(deadline).toBe(daysLater(since, 30));
  deactivatedAt = since;
  await expect(hse.getByRole("button", { name: "Activate", exact: true })).toBeVisible();
});

test("W10: HSE is activated again within the 30 days, with no deadline left", async ({ page }) => {
  await openTheClient(page);
  await row(modules(page), "HSE").getByRole("button", { name: "Activate", exact: true }).click();
  await expect(page).toHaveURL(/\/platform\/clients\/[0-9a-f-]{36}\?done=moduleActivated$/);

  const hse = row(modules(page), "HSE");
  await expect(badge(hse)).toHaveText("Active");
  const cell = hse.getByRole("cell").nth(1);
  await expect(cell).not.toContainText("Data deleted after");
  const [since] = await times(cell);
  expect(deactivatedAt).not.toBe("");
  expect(since >= deactivatedAt).toBe(true);
});

test("W11: the features of the platform, the empty state or a feature switched on and off", async ({ page }) => {
  await openTheClient(page);
  await expect(page.getByRole("heading", { level: 3, name: "Features" })).toBeVisible();
  if (FEATURE === undefined) {
    await expect(page.getByText("No features yet", { exact: true })).toBeVisible();
    await expect(features(page)).toHaveCount(0);
    return;
  }
  // R3 only: the test feature of the workspace, on the HSE module.
  const feature = () => row(features(page), FEATURE);
  await expect(feature().getByRole("cell").nth(1)).toHaveText("HSE");
  await expect(badge(feature())).toHaveText("Inactive");
  await expect(feature().getByRole("cell").nth(2)).not.toContainText("Since");
  await feature().getByRole("button", { name: "Activate", exact: true }).click();
  await expect(page).toHaveURL(/\/platform\/clients\/[0-9a-f-]{36}\?done=featureActivated$/);
  await expect(page.getByText("The feature was activated.")).toBeVisible();
  await expect(badge(feature())).toHaveText("Active");

  await feature().getByRole("button", { name: "Deactivate", exact: true }).click();
  await expect(page).toHaveURL(/\/platform\/clients\/[0-9a-f-]{36}\?done=featureDeactivated$/);
  await expect(page.getByText("The feature was deactivated.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const cell = feature().getByRole("cell").nth(2);
  await expect(badge(feature())).toHaveText("Inactive");
  await expect(cell).toContainText(/Since \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/);
  await expect(cell).not.toContainText("Data deleted after");
});
