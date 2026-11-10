import { randomUUID } from "node:crypto";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { acceptInvitation, pickOption, pickTimeZone, seedPassword, signIn } from "./helpers";

// Step 4d (docs/app.md, L1, U1 to U10): visit types, refusal reasons, the client settings and the overrides of a
// site, end to end on the local stack. The run creates its own client through the /platform and /client areas;
// unique addresses per run (L10).
const RUN = Date.now().toString(36);
const address = (role: string) => `e2e+${RUN}-${role}@atrium.test`;
const CLIENT = `E2E ${RUN} settings`;
const SITE = `Site ${RUN} settings`;
const PASSWORD = `e2e-${randomUUID()}`;
const PLATFORM_ADMIN = "platform-admin@atrium.test";

test.describe.configure({ mode: "serial" });

const row = (scope: Page | Locator, text: string) => scope.getByRole("row").filter({ hasText: text });
const summary = (page: Page) => page.getByRole("table", { name: "Values in force" });

// The cells of a setting in the table of values in force: the client value, the site override and the value in force.
async function expectSetting(page: Page, setting: string, client: string, site: string, effective: string) {
  const cells = row(summary(page), setting).getByRole("cell");
  await expect(cells.nth(1)).toHaveText(client);
  await expect(cells.nth(2)).toHaveText(site);
  await expect(cells.nth(3)).toHaveText(effective);
}

async function signInAdmin(page: Page) {
  await signIn(page, address("ca"), PASSWORD);
  await expect(page).toHaveURL(/\/client\/accounts$/);
}

async function signInResponsible(page: Page) {
  await signIn(page, address("resp"), PASSWORD);
  await expect(page).toHaveURL(/\/site\/accounts$/);
}

test("the client of the run: a site and its site responsible", async ({ page, browser }) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await page.goto("/platform/clients/new");
  await page.getByLabel("Client name").fill(CLIENT);
  await page.getByLabel("Client-admin name").fill("E2E client admin");
  await page.getByLabel("Client-admin email").fill(address("ca"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page).toHaveURL(/\/platform\/clients\?done=created$/);

  const admin = await acceptInvitation(browser, address("ca"), PASSWORD);
  await expect(admin.locator("a[data-sidebar=menu-button]")).toHaveText([
    "Visits",
    "Accounts",
    "Sites",
    "Visit types",
    "Refusal reasons",
    "Settings",
    "Privacy notice",
  ]);
  await admin.goto("/client/sites/new");
  await admin.getByLabel("Site name").fill(SITE);
  await admin.getByLabel("Address").fill("Example street 40, Mons");
  await pickTimeZone(admin, "Europe/Brussels");
  await admin.getByLabel("Reception account email").fill(address("rec"));
  await admin.getByLabel("Security account email").fill(address("sec"));
  await admin.getByRole("button", { name: "Create and invite" }).click();
  await expect(admin).toHaveURL(/\/client\/sites\?done=created$/);

  await admin.goto("/client/accounts/new");
  await admin.getByLabel("Name", { exact: true }).fill("E2E responsible");
  await admin.getByLabel("Email", { exact: true }).fill(address("resp"));
  await pickOption(admin, "Site", SITE);
  await admin.getByRole("checkbox", { name: "Site responsible" }).click();
  await admin.getByRole("button", { name: "Send the invitation" }).click();
  await expect(admin).toHaveURL(/\/client\/accounts\?done=invited$/);
  await admin.context().close();

  const responsible = await acceptInvitation(browser, address("resp"), PASSWORD);
  await expect(responsible).toHaveURL(/\/site\/accounts$/);
  await responsible.context().close();
});

test("U3, U4: the client-admin creates visit types, with the code checked", async ({ page }) => {
  await signInAdmin(page);
  await page.getByRole("link", { name: "Visit types", exact: true }).click();
  await expect(page.getByText("No visit types yet")).toBeVisible();
  await page.getByRole("link", { name: "New visit type" }).first().click();
  await page.getByRole("button", { name: "Create the visit type" }).click();
  await expect(page.getByText("Fill in this field.")).toHaveCount(3);

  await page.getByLabel("Label", { exact: true }).fill("Interview candidate");
  await page.getByLabel("Code", { exact: true }).fill("Interview Candidate");
  await pickOption(page, "Zone", "Office");
  await page.getByRole("checkbox", { name: "Email" }).click();
  await page.getByRole("button", { name: "Create the visit type" }).click();
  await expect(page.getByText("Use lower case letters, digits and underscores, starting with a letter.")).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill("interview");
  await page.getByRole("button", { name: "Create the visit type" }).click();
  await expect(page).toHaveURL(/\/client\/visit-types\?done=created$/);
  const interview = row(page, "Interview candidate");
  await expect(interview).toContainText("interview");
  await expect(interview).toContainText("Office");
  await expect(interview).toContainText("Email");
  await expect(interview).toContainText("Active");

  await page.getByRole("link", { name: "New visit type" }).first().click();
  await page.getByLabel("Label", { exact: true }).fill("Interview again");
  await page.getByLabel("Code", { exact: true }).fill("interview");
  await pickOption(page, "Zone", "Gate");
  await page.getByRole("button", { name: "Create the visit type" }).click();
  await expect(page.getByText("The client already has an entry with this code.")).toBeVisible();
  await page.getByLabel("Label", { exact: true }).fill("Delivery");
  await page.getByLabel("Code", { exact: true }).fill("delivery");
  await page.getByRole("checkbox", { name: "Vehicle plate" }).click();
  await page.getByRole("button", { name: "Create the visit type" }).click();
  await expect(page).toHaveURL(/\/client\/visit-types\?done=created$/);
  await expect(row(page, "Delivery")).toContainText("Gate");
  await expect(row(page, "Delivery")).toContainText("Vehicle plate");
});

test("U4, U5: the client-admin edits a visit type, deactivates it and deletes an unused one", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/client/visit-types");
  await page.getByRole("link", { name: "Interview candidate", exact: true }).click();
  await expect(page.getByText("interview", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Code", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Zone", { exact: true })).toHaveCount(0);
  await page.getByLabel("Label", { exact: true }).fill("Interview");
  await page.getByRole("checkbox", { name: "Phone" }).click();
  await page.getByRole("checkbox", { name: "Active" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(/\/client\/visit-types\?done=updated$/);
  const interview = row(page, "Interview");
  await expect(interview).toContainText("Phone");
  await expect(interview).toContainText("Inactive");

  await page.getByRole("link", { name: "Delivery", exact: true }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Delete this visit type?");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/client\/visit-types\?done=deleted$/);
  await expect(page.getByRole("link", { name: "Delivery", exact: true })).toHaveCount(0);
  await expect(page.getByRole("row")).toHaveCount(2);
});

test("U3, U5: the client-admin manages the refusal reasons", async ({ page }) => {
  await signInAdmin(page);
  await page.getByRole("link", { name: "Refusal reasons", exact: true }).click();
  for (const [label, code] of [
    ["Wrong day", "wrong_day"],
    ["Not expected", "not_expected"],
  ]) {
    await page.getByRole("link", { name: "New refusal reason" }).first().click();
    await page.getByLabel("Label", { exact: true }).fill(label);
    await page.getByLabel("Code", { exact: true }).fill(code);
    await page.getByRole("button", { name: "Create the refusal reason" }).click();
    await expect(page).toHaveURL(/\/client\/refusal-reasons\?done=created$/);
  }
  await page.getByRole("link", { name: "New refusal reason" }).first().click();
  await page.getByLabel("Label", { exact: true }).fill("Wrong day again");
  await page.getByLabel("Code", { exact: true }).fill("wrong_day");
  await page.getByRole("button", { name: "Create the refusal reason" }).click();
  await expect(page.getByText("The client already has an entry with this code.")).toBeVisible();

  await page.goto("/client/refusal-reasons");
  await page.getByRole("link", { name: "Wrong day", exact: true }).click();
  await page.getByLabel("Label", { exact: true }).fill("Wrong day of visit");
  await page.getByRole("checkbox", { name: "Active" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(/\/client\/refusal-reasons\?done=updated$/);
  await expect(row(page, "Wrong day of visit")).toContainText("Inactive");

  await page.getByRole("link", { name: "Not expected", exact: true }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/client\/refusal-reasons\?done=deleted$/);
  await expect(page.getByRole("link", { name: "Not expected", exact: true })).toHaveCount(0);
});

test("U7: the client-admin edits the client settings", async ({ page }) => {
  await signInAdmin(page);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/client\/settings$/);
  await expect(page.getByLabel("Automatic check-out time")).toHaveValue("22:00");
  await expect(page.getByLabel("Host waiting period (minutes)")).toHaveValue("25");
  await page.getByLabel("Working hours end").fill("07:00");
  await page.getByLabel("Host waiting period (minutes)").fill("200");
  await page.getByRole("button", { name: "Save the settings" }).click();
  await expect(page.getByText("The working hours must end after they start.")).toBeVisible();
  await expect(page.getByText("Enter a whole number of minutes from 5 to 120.")).toBeVisible();

  await page.getByLabel("Working hours end").fill("17:30");
  await page.getByLabel("Host waiting period (minutes)").fill("30");
  await page.getByLabel("Visitor data retention (months)").fill("10");
  await page.getByRole("button", { name: "Save the settings" }).click();
  await expect(page).toHaveURL(/\/client\/settings\?done=updated$/);
  await expect(page.getByText("The settings were saved.")).toBeVisible();
  await expect(page.getByLabel("Working hours end")).toHaveValue("17:30");
  await expect(page.getByLabel("Host waiting period (minutes)")).toHaveValue("30");
  await expect(page.getByLabel("Visitor data retention (months)")).toHaveValue("10");
});

test("U2, U8: the client-admin overrides the automatic check-out time of the site", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/client/sites");
  await page.getByRole("link", { name: SITE, exact: true }).click();
  await page.getByRole("link", { name: "Setting overrides" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Settings: ${SITE}` })).toBeVisible();
  await expectSetting(page, "Automatic check-out time", "22:00", "None", "22:00");
  await page.getByLabel("Automatic check-out time").fill("20:00");
  await page.getByRole("button", { name: "Save the overrides" }).click();
  await expect(page).toHaveURL(/\/settings\?done=updated$/);
  await expectSetting(page, "Automatic check-out time", "22:00", "20:00", "20:00");
  await expectSetting(page, "Host waiting period (minutes)", "30", "None", "30");
});

test("U8: the site-responsible overrides his site, and can only shorten a retention", async ({ page }) => {
  await signInResponsible(page);
  await expect(page.locator("a[data-sidebar=menu-button]")).toHaveText(["Visits", "Arrivals", "Accounts", "Settings"]);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/site\/settings$/);
  await expect(page.getByLabel("Automatic check-out time")).toHaveValue("20:00");
  await page.getByLabel("Visitor data retention (months)").fill("11");
  await page.getByRole("button", { name: "Save the overrides" }).click();
  await expect(page.getByText("A site can only shorten a retention: use a value no higher than the client value.")).toBeVisible();
  await page.getByLabel("Working hours start").fill("07:30");
  await page.getByRole("button", { name: "Save the overrides" }).click();
  await expect(page.getByText("Set both the start and the end of the working hours, or neither.")).toBeVisible();

  await page.getByLabel("Working hours start").fill("");
  await page.getByLabel("Visitor data retention (months)").fill("6");
  await page.getByLabel("Host waiting period (minutes)").fill("15");
  await page.getByRole("button", { name: "Save the overrides" }).click();
  await expect(page).toHaveURL(/\/site\/settings\?done=updated$/);
  await expectSetting(page, "Visitor data retention (months)", "10", "6", "6");
  await expectSetting(page, "Host waiting period (minutes)", "30", "15", "15");
  await expectSetting(page, "Automatic check-out time", "22:00", "20:00", "20:00");
  for (const path of ["/client/settings", "/client/visit-types", "/client/refusal-reasons"]) {
    expect((await page.goto(path))?.status()).toBe(404);
  }
});

test("U9: a client retention lowered below the override flags it as without effect", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/client/settings");
  await page.getByLabel("Visitor data retention (months)").fill("5");
  await page.getByRole("button", { name: "Save the settings" }).click();
  await expect(page).toHaveURL(/\/client\/settings\?done=updated$/);

  await page.goto("/client/sites");
  await page.getByRole("link", { name: SITE, exact: true }).click();
  await page.getByRole("link", { name: "Setting overrides" }).click();
  const retention = row(summary(page), "Visitor data retention (months)");
  await expect(retention).toContainText("No effect: the client value is lower");
  await expectSetting(page, "Visitor data retention (months)", "5", "6No effect: the client value is lower", "5");
  await expect(row(summary(page), "Host waiting period (minutes)")).not.toContainText("No effect");
});

test("U8: clearing every field removes the overrides of the site", async ({ page }) => {
  await signInResponsible(page);
  await page.goto("/site/settings");
  for (const label of ["Automatic check-out time", "Host waiting period (minutes)", "Visitor data retention (months)"]) {
    await page.getByLabel(label).fill("");
  }
  await page.getByRole("button", { name: "Save the overrides" }).click();
  await expect(page).toHaveURL(/\/site\/settings\?done=cleared$/);
  await expect(page.getByText("The site has no overrides: it uses the client values.")).toBeVisible();
  await expect(summary(page).getByRole("cell", { name: "None", exact: true })).toHaveCount(6);
  await expectSetting(page, "Visitor data retention (months)", "5", "None", "5");
});
