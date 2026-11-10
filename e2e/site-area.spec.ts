import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import { acceptInvitation, inviteLink, pickOption, pickTimeZone, seedPassword, signIn } from "./helpers";

// Step 4c (docs/app.md, L1, T1 to T6): the /site area of a site-responsible, end to end on the local stack. The
// run creates its own client through the /platform and /client areas; unique addresses per run (L10).
const RUN = Date.now().toString(36);
const address = (role: string) => `e2e+${RUN}-${role}@atrium.test`;
const CLIENT = `E2E ${RUN} site area`;
const SITE = `Site ${RUN}`;
const PASSWORD = `e2e-${randomUUID()}`;
const PLATFORM_ADMIN = "platform-admin@atrium.test";
const TAKEN = "admin-a@atrium.test";

test.describe.configure({ mode: "serial" });

const row = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });

// The account ids the client-admin's list links to, by display name.
const ids: Record<string, string> = {};

async function signInResponsible(page: Page) {
  await signIn(page, address("resp"), PASSWORD);
  await expect(page).toHaveURL(/\/site\/accounts$/);
}

test("the client of the run: a site without its security account, and two site responsibles", async ({ page, browser }) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await page.goto("/platform/clients/new");
  await page.getByLabel("Client name").fill(CLIENT);
  await page.getByLabel("Client-admin name").fill("E2E client admin");
  await page.getByLabel("Client-admin email").fill(address("ca"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page).toHaveURL(/\/platform\/clients\?done=created$/);

  const admin = await acceptInvitation(browser, address("ca"), PASSWORD);
  await expect(admin).toHaveURL(/\/client\/accounts$/);
  await admin.goto("/client/sites/new");
  await admin.getByLabel("Site name").fill(SITE);
  await admin.getByLabel("Address").fill("Example street 30, Mons");
  await pickTimeZone(admin, "Europe/Brussels");
  await admin.getByLabel("Reception account email").fill(address("rec"));
  await admin.getByLabel("Security account email").fill(TAKEN);
  await admin.getByRole("button", { name: "Create and invite" }).click();
  await expect(admin).toHaveURL(/\/client\/sites\?done=createdIncomplete$/);

  for (const [name, role] of [
    ["E2E responsible", "resp"],
    ["E2E other responsible", "resp2"],
  ]) {
    await admin.goto("/client/accounts/new");
    await admin.getByLabel("Name", { exact: true }).fill(name);
    await admin.getByLabel("Email", { exact: true }).fill(address(role));
    await pickOption(admin, "Site", SITE);
    await admin.getByRole("checkbox", { name: "Site responsible" }).click();
    await admin.getByRole("button", { name: "Send the invitation" }).click();
    await expect(admin).toHaveURL(/\/client\/accounts\?done=invited$/);
  }

  // Q2: the client-admin places himself on the site as a host, so the site lists a client-admin.
  await admin.getByRole("link", { name: "E2E client admin", exact: true }).click();
  await pickOption(admin, "Site", SITE);
  await admin.getByRole("checkbox", { name: "Host" }).click();
  await admin.getByRole("button", { name: "Place on the site" }).click();
  await expect(admin).toHaveURL(/\/client\/accounts\?done=updated$/);

  for (const name of ["E2E client admin", "E2E responsible", "E2E other responsible", `Reception, ${SITE}`]) {
    const href = await admin.getByRole("link", { name, exact: true }).getAttribute("href");
    ids[name] = href?.split("/").pop() ?? "";
    expect(ids[name]).toMatch(/^[0-9a-f-]{36}$/);
  }
  await admin.context().close();
});

test("the site-responsible lands on the accounts of his site, without the other areas", async ({ browser }) => {
  const page = await acceptInvitation(browser, address("resp"), PASSWORD);
  await expect(page).toHaveURL(/\/site\/accounts$/);
  await expect(page.getByRole("heading", { level: 1, name: "Accounts" })).toBeVisible();
  await expect(page.getByTestId("shell-context")).toHaveText(`Site: ${SITE}`);
  await expect(page.locator("a[data-sidebar=menu-button]")).toHaveText(["Visits", "Arrivals", "Accounts", "Settings"]);
  await page.goto("/");
  await expect(page).toHaveURL(/\/site\/accounts$/);
  expect((await page.goto("/client/accounts"))?.status()).toBe(404);
  expect((await page.goto("/platform/clients"))?.status()).toBe(404);
  await page.context().close();
});

test("T3: the list shows every account of the site, with links only where N3 allows an edit", async ({ page }) => {
  await signInResponsible(page);
  await expect(row(page, "E2E client admin")).toContainText("Client-admin");
  await expect(row(page, "E2E client admin")).toContainText(address("ca"));
  await expect(row(page, "E2E other responsible")).toContainText("Invitation pending");
  await expect(row(page, `Reception, ${SITE}`)).toContainText("Reception");
  await expect(page.getByRole("row")).toHaveCount(5);
  for (const name of ["E2E client admin", "E2E responsible", "E2E other responsible"]) {
    await expect(row(page, name).getByRole("link")).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: `Reception, ${SITE}`, exact: true })).toBeVisible();
});

test("T5: a client-admin, another responsible and oneself have no account page in /site", async ({ page }) => {
  await signInResponsible(page);
  for (const name of ["E2E client admin", "E2E other responsible", "E2E responsible"]) {
    expect((await page.goto(`/site/accounts/${ids[name]}`))?.status()).toBe(404);
  }
  expect((await page.goto(`/site/accounts/${randomUUID()}`))?.status()).toBe(404);
});

test("T4: the site-responsible invites a host to his site", async ({ page }) => {
  await signInResponsible(page);
  await page.getByRole("link", { name: "New account" }).first().click();
  await expect(page).toHaveURL(/\/site\/accounts\/new$/);
  await expect(page.getByRole("checkbox", { name: "Site responsible" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Client-admin" })).toHaveCount(0);
  await page.getByLabel("Name", { exact: true }).fill("E2E host");
  await page.getByLabel("Email", { exact: true }).fill(address("host"));
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page.getByText("Choose at least one role on the site.")).toBeVisible();

  await page.getByRole("checkbox", { name: "Host" }).click();
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page).toHaveURL(/\/site\/accounts\?done=invited$/);
  const host = row(page, "E2E host");
  await expect(host).toContainText("Invitation pending");
  await expect(host).toContainText("Host");
  expect(await inviteLink(address("host"))).toContain("/auth/confirm?token_hash=");
});

test("T5: the site-responsible edits the name and the roles of the host", async ({ page }) => {
  await signInResponsible(page);
  await page.getByRole("link", { name: "E2E host", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Site responsible" })).toHaveCount(0);
  await page.getByLabel("Name", { exact: true }).fill("E2E host renamed");
  await page.getByRole("button", { name: "Save the name" }).click();
  await expect(page).toHaveURL(/\/site\/accounts\?done=updated$/);

  await page.getByRole("link", { name: "E2E host renamed", exact: true }).click();
  await page.getByRole("checkbox", { name: "Host" }).click();
  await page.getByRole("button", { name: "Save the roles" }).click();
  await expect(page.getByText("Choose at least one role on the site.")).toBeVisible();
  await page.getByRole("checkbox", { name: "HSE" }).click();
  await page.getByRole("button", { name: "Save the roles" }).click();
  await expect(page).toHaveURL(/\/site\/accounts\?done=updated$/);
  const host = row(page, "E2E host renamed");
  await expect(host).toContainText("HSE");
  await expect(host).not.toContainText("Host");
});

test("T5: the site-responsible renames the reception account", async ({ page }) => {
  await signInResponsible(page);
  await page.getByRole("link", { name: `Reception, ${SITE}`, exact: true }).click();
  await expect(page.getByText("Reception account of this site.")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(`Front desk, ${SITE}`);
  await page.getByRole("button", { name: "Save the name" }).click();
  await expect(page).toHaveURL(/\/site\/accounts\?done=updated$/);
  await expect(row(page, `Front desk, ${SITE}`)).toContainText("Reception");
});

test("T3, E8: the site-responsible invites the missing security account", async ({ page }) => {
  await signInResponsible(page);
  const form = page.getByRole("form", { name: "Security" });
  await expect(page.getByText("This site has no Security account.")).toBeVisible();
  await form.getByLabel("Email").fill(TAKEN);
  await form.getByRole("button", { name: "Send the invitation" }).click();
  await expect(form.getByText("This email address cannot be invited.")).toBeVisible();
  await form.getByLabel("Email").fill(address("sec"));
  await form.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page).toHaveURL(/\/site\/accounts\?done=invited$/);
  await expect(row(page, `Security, ${SITE}`)).toContainText("Invitation pending");
  await expect(page.getByText("This site has no Security account.")).toHaveCount(0);
});

test("the host keeps the actor page, without the site area", async ({ browser }) => {
  const host = await acceptInvitation(browser, address("host"), PASSWORD);
  await expect(host).toHaveURL(/\/$/);
  await expect(host.getByText("Individual account", { exact: true })).toBeVisible();
  expect((await host.goto("/site/accounts"))?.status()).toBe(404);
  await host.context().close();
});
