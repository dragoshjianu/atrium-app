import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import {
  acceptInvitation,
  inviteLink,
  mailCount,
  pickOption,
  pickTimeZone,
  seedPassword,
  signIn,
  signOut,
} from "./helpers";

// Step 4b (docs/app.md, L1, L2, L9, E8, Q1 to Q3): the /client area of a client-admin, end to end on the local
// stack. The run creates its own client through the /platform area; unique addresses per run (L10).
const RUN = Date.now().toString(36);
const address = (role: string) => `e2e+${RUN}-${role}@atrium.test`;
const CLIENT = `E2E ${RUN} client area`;
const SITE1 = `Site one ${RUN}`;
const SITE1_RENAMED = `Site one ${RUN} renamed`;
const SITE2 = `Site two ${RUN}`;
const PASSWORD = `e2e-${randomUUID()}`;
const PLATFORM_ADMIN = "platform-admin@atrium.test";
const TAKEN = "admin-a@atrium.test";

test.describe.configure({ mode: "serial" });

const row = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });

async function signInAdmin(page: Page) {
  await signIn(page, address("ca"), PASSWORD);
  await expect(page).toHaveURL(/\/client\/accounts$/);
}

test("a platform admin creates the client of the run", async ({ page }) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await page.goto("/platform/clients/new");
  await page.getByLabel("Client name").fill(CLIENT);
  await page.getByLabel("Client-admin name").fill("E2E client admin");
  await page.getByLabel("Client-admin email").fill(address("ca"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page).toHaveURL(/\/platform\/clients\?done=created$/);
});

test("the client-admin lands on the accounts list of the client", async ({ browser }) => {
  const page = await acceptInvitation(browser, address("ca"), PASSWORD);
  await expect(page).toHaveURL(/\/client\/accounts$/);
  await expect(page.getByRole("heading", { level: 1, name: "Accounts" })).toBeVisible();
  await expect(page.getByTestId("shell-context")).toHaveText(`Client: ${CLIENT}`);
  await expect(page.locator("a[data-sidebar=menu-button]")).toHaveText([
    "Visits",
    "Accounts",
    "Sites",
    "Visit types",
    "Refusal reasons",
    "Settings",
    "Privacy notice",
  ]);
  const me = row(page, "E2E client admin");
  await expect(me).toContainText(address("ca"));
  await expect(me).toContainText("No site");
  await expect(me).toContainText("Client-admin");
  await expect(me).not.toContainText("Invitation pending");
  await page.goto("/");
  await expect(page).toHaveURL(/\/client\/accounts$/);
  expect((await page.goto("/platform/clients"))?.status()).toBe(404);
  await page.context().close();
});

test("the client-admin creates a site with its reception and security accounts", async ({ page }) => {
  await signInAdmin(page);
  await page.getByRole("link", { name: "Sites", exact: true }).click();
  await expect(page.getByText("No sites yet")).toBeVisible();
  await page.getByRole("link", { name: "New site" }).first().click();
  await expect(page).toHaveURL(/\/client\/sites\/new$/);

  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page.getByText("Fill in this field.", { exact: true })).toHaveCount(5);

  await page.getByLabel("Site name").fill(SITE1);
  await page.getByLabel("Address").fill("Example street 10, Brussels");
  await pickTimeZone(page, "Europe/Brussels");
  await page.getByLabel("Reception account email").fill(address("rec1"));
  await page.getByLabel("Security account email").fill(address("rec1").toUpperCase());
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page.getByText("Use a different address for each account.")).toBeVisible();
  await expect(page.getByLabel("Time zone", { exact: true })).toHaveValue("Europe/Brussels");

  await page.getByLabel("Security account email").fill(address("sec1"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page).toHaveURL(/\/client\/sites\?done=created$/);
  await expect(page.getByText("The site was created, and its reception")).toBeVisible();
  const site = row(page, SITE1);
  await expect(site).toContainText("Europe/Brussels");
  await expect(site).toContainText("Complete");
  expect(await inviteLink(address("rec1"))).toContain("/auth/confirm?token_hash=");
  expect(await inviteLink(address("sec1"))).toContain("/auth/confirm?token_hash=");
});

test("a site name is unique in the client, and no invitation leaves for it", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/client/sites/new");
  await page.getByLabel("Site name").fill(SITE1);
  await page.getByLabel("Address").fill("Another street");
  await pickTimeZone(page, "Europe/Brussels");
  await page.getByLabel("Reception account email").fill(address("rec-dup"));
  await page.getByLabel("Security account email").fill(address("sec-dup"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page.getByText("This record already exists.")).toBeVisible();
  expect(await mailCount(address("rec-dup"))).toBe(0);
});

test("E8: a failed invitation leaves the site incomplete, with a new invitation on its page", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/client/sites/new");
  await page.getByLabel("Site name").fill(SITE2);
  await page.getByLabel("Address").fill("Example street 20, Bucharest");
  await pickTimeZone(page, "Europe/Bucharest");
  await page.getByLabel("Reception account email").fill(TAKEN);
  await page.getByLabel("Security account email").fill(address("sec2"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page).toHaveURL(/\/client\/sites\?done=createdIncomplete$/);
  await expect(row(page, SITE2)).toContainText("Incomplete");

  await page.getByRole("link", { name: SITE2, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: SITE2 })).toBeVisible();
  const form = page.getByRole("form", { name: "Reception" });
  await expect(page.getByText("This site has no Reception account.")).toBeVisible();
  await form.getByLabel("Email").fill(TAKEN);
  await form.getByRole("button", { name: "Send the invitation" }).click();
  await expect(form.getByText("This email address cannot be invited.")).toBeVisible();
  await form.getByLabel("Email").fill(address("rec2"));
  await form.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page).toHaveURL(/\/client\/sites\?done=invited$/);
  await expect(row(page, SITE2)).toContainText("Complete");

  // Q1: the shared accounts are named after their kind and their site.
  await page.goto("/client/accounts");
  await expect(row(page, `Reception, ${SITE2}`)).toContainText("Invitation pending");
  await expect(row(page, `Security, ${SITE2}`)).toContainText(address("sec2"));
});

test("the client-admin invites a host to a site", async ({ page }) => {
  await signInAdmin(page);
  await page.getByRole("link", { name: "New account" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("E2E host");
  await page.getByLabel("Email", { exact: true }).fill(address("host"));
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page.getByText("Choose a site, or make the account a client-admin.")).toBeVisible();

  await pickOption(page, "Site", SITE1);
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page.getByText("Choose at least one role on the site.")).toBeVisible();

  await page.getByRole("checkbox", { name: "Host" }).click();
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page).toHaveURL(/\/client\/accounts\?done=invited$/);
  const host = row(page, "E2E host");
  await expect(host).toContainText("Invitation pending");
  await expect(host).toContainText(SITE1);
  await expect(host).toContainText("Host");
});

test("the host lands on the visits (Y4) and reception on the board of the day (J8), without the client area", async ({ browser }) => {
  const host = await acceptInvitation(browser, address("host"), PASSWORD);
  await expect(host).toHaveURL(/\/visits$/);
  await expect(host.locator("a[data-sidebar=menu-button]")).toHaveText(["Visits", "Approvals"]);
  expect((await host.goto("/client/accounts"))?.status()).toBe(404);
  await host.context().close();

  const reception = await acceptInvitation(browser, address("rec1"), PASSWORD);
  await expect(reception).toHaveURL(/\/arrivals$/);
  await expect(reception.getByRole("heading", { level: 1, name: "Arrivals today" })).toBeVisible();
  await expect(reception.locator("a[data-sidebar=menu-button]")).toHaveText(["Arrivals"]);
  expect((await reception.goto("/client/sites"))?.status()).toBe(404);
  await reception.context().close();
});

test("the client-admin edits the name, the roles and the flag of an account", async ({ page }) => {
  await signInAdmin(page);
  await page.getByRole("link", { name: "E2E host", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("E2E host renamed");
  await page.getByRole("button", { name: "Save the name" }).click();
  await expect(page).toHaveURL(/\/client\/accounts\?done=updated$/);

  await page.getByRole("link", { name: "E2E host renamed", exact: true }).click();
  await expect(page.getByText(`Site: ${SITE1}.`)).toBeVisible();
  await page.getByRole("checkbox", { name: "Host" }).click();
  await page.getByRole("button", { name: "Save the roles" }).click();
  await expect(page.getByText("Choose at least one role on the site.")).toBeVisible();
  await page.getByRole("checkbox", { name: "HSE" }).click();
  await page.getByRole("checkbox", { name: "Site responsible" }).click();
  await page.getByRole("button", { name: "Save the roles" }).click();
  await expect(page).toHaveURL(/\/client\/accounts\?done=updated$/);
  const host = row(page, "E2E host renamed");
  await expect(host).toContainText("Site responsible");
  await expect(host).toContainText("HSE");
  await expect(host).not.toContainText("Host");

  await page.getByRole("link", { name: "E2E host renamed", exact: true }).click();
  await page.getByRole("checkbox", { name: "Client-admin" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/client\/accounts\?done=updated$/);
  await expect(row(page, "E2E host renamed")).toContainText("Client-admin");
  await page.getByRole("link", { name: "E2E host renamed", exact: true }).click();
  await page.getByRole("checkbox", { name: "Client-admin" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/client\/accounts\?done=updated$/);
  await expect(row(page, "E2E host renamed")).not.toContainText("Client-admin");
});

test("Q2, Q3: the client-admin places himself on a site once and has no control of his own flag", async ({ page }) => {
  await signInAdmin(page);
  await page.getByRole("link", { name: "E2E client admin", exact: true }).click();
  await expect(page.getByText("You are a client-admin of this client.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Client-admin" })).toHaveCount(0);

  await page.getByRole("button", { name: "Place on the site" }).click();
  await expect(page.getByText("Fill in this field.", { exact: true })).toBeVisible();
  await pickOption(page, "Site", SITE2);
  await page.getByRole("checkbox", { name: "Host" }).click();
  await page.getByRole("button", { name: "Place on the site" }).click();
  await expect(page).toHaveURL(/\/client\/accounts\?done=updated$/);
  await expect(row(page, "E2E client admin")).toContainText(SITE2);

  await page.getByRole("link", { name: "E2E client admin", exact: true }).click();
  await expect(page.getByText(`Site: ${SITE2}.`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Place on the site" })).toHaveCount(0);
});

test("N2: a client-admin without a site keeps the flag", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/client/accounts/new");
  await page.getByLabel("Name", { exact: true }).fill("E2E second admin");
  await page.getByLabel("Email", { exact: true }).fill(address("ca2"));
  await page.getByRole("checkbox", { name: "Client-admin" }).click();
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page).toHaveURL(/\/client\/accounts\?done=invited$/);
  await expect(row(page, "E2E second admin")).toContainText("No site");

  await page.getByRole("link", { name: "E2E second admin", exact: true }).click();
  await page.getByRole("checkbox", { name: "Client-admin" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("This change would leave the client without a client-admin or an account without a site."),
  ).toBeVisible();
});

test("the client-admin edits a site", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/client/sites");
  await page.getByRole("link", { name: SITE1, exact: true }).click();
  await expect(page.getByLabel("Time zone", { exact: true })).toHaveValue("Europe/Brussels");
  await page.getByLabel("Site name").fill(SITE2);
  await page.getByRole("button", { name: "Save the site" }).click();
  await expect(page.getByText("This record already exists.")).toBeVisible();

  await page.getByLabel("Site name").fill(SITE1_RENAMED);
  await pickTimeZone(page, "Europe/Bucharest");
  await page.getByRole("button", { name: "Save the site" }).click();
  await expect(page).toHaveURL(/\/client\/sites\?done=updated$/);
  await expect(row(page, SITE1_RENAMED)).toContainText("Europe/Bucharest");
  await signOut(page);
});
