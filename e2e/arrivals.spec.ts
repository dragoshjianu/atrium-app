import { randomUUID } from "node:crypto";

import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";

import { acceptInvitation, latestMail, mailCount, pickOption, pickTimeZone, seedPassword, signIn, signOut } from "./helpers";

// Step 6b (docs/app.md, J1 to J13, K2 to K13): the privacy notice, the board of the day, the host's approvals and the
// return URL, end to end on the local stack, with the email to the host read in Mailpit. The run creates its own
// client, site, visit types, refusal reason and accounts; unique addresses per run (L10). The end of a wait is covered
// by pgTAP and Vitest (J14, K13): the shortest wait is 5 minutes.
const RUN = Date.now().toString(36);
const address = (role: string) => `e2e+${RUN}-${role}@atrium.test`;
const visitor = (name: string) => `e2e+${RUN}-${name}@example.test`;
const CLIENT = `E2E ${RUN} arrivals`;
const SITE = `Site ${RUN} arrivals`;
const PASSWORD = `e2e-${randomUUID()}`;
const PLATFORM_ADMIN = "platform-admin@atrium.test";
const TAKEN = "admin-a@atrium.test";
const MEETING = "E2E meeting";
const SECURE = "E2E secure area";
const REASON = "E2E not expected today";
const NOTICE_1 = `Privacy notice of run ${RUN}.\nWe keep your name for the visit.`;
const NOTICE_2 = `Privacy notice of run ${RUN}, second version.\nWe keep your name and company for the visit.`;
const WAIT = /Waiting for the host until ([01][0-9]|2[0-3]):[0-5][0-9]/;

test.describe.configure({ mode: "serial" });

const visitCard = (page: Page, type: string) => page.getByRole("region").filter({ hasText: type }).first();
const row = (scope: Page | Locator, name: string) => scope.getByRole("row").filter({ hasText: name });
const counter = (page: Page, name: string, value: number) => page.getByLabel(`${name}: ${value}`, { exact: true });

async function signInAs(page: Page, role: string) {
  await signIn(page, address(role), PASSWORD);
}

async function newPage(browser: Browser, role: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, role);
  return page;
}

async function publish(page: Page, text: string, version: number) {
  await page.goto("/client/privacy-notice");
  await page.getByLabel("Text", { exact: true }).fill(text);
  await page.getByRole("button", { name: `Publish version ${version}` }).click();
  await expect(page.getByRole("dialog", { name: `Publish version ${version}?` })).toBeVisible();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
}

test("the client of the run: a site with reception, two visit types, a refusal reason, a host and a site-responsible", async ({
  page,
  browser,
}) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await page.goto("/platform/clients/new");
  await page.getByLabel("Client name").fill(CLIENT);
  await page.getByLabel("Client-admin name").fill("E2E client admin");
  await page.getByLabel("Client-admin email").fill(address("ca"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page).toHaveURL(/\/platform\/clients\?done=created$/);

  const admin = await acceptInvitation(browser, address("ca"), PASSWORD);
  await admin.goto("/client/sites/new");
  await admin.getByLabel("Site name").fill(SITE);
  await admin.getByLabel("Address").fill("Example street 66, Mons");
  await pickTimeZone(admin, "Europe/Brussels");
  await admin.getByLabel("Reception account email").fill(address("rec"));
  await admin.getByLabel("Security account email").fill(TAKEN);
  await admin.getByRole("button", { name: "Create and invite" }).click();
  await expect(admin).toHaveURL(/\/client\/sites\?done=createdIncomplete$/);

  for (const [label, requirements] of [
    [MEETING, []],
    [SECURE, ["Identity document"]],
  ] as const) {
    await admin.goto("/client/visit-types/new");
    await admin.getByLabel("Label").fill(label);
    await admin.getByLabel("Code").fill(label.toLowerCase().replace(/[^a-z]+/g, "_"));
    await pickOption(admin, "Zone", "Office");
    for (const name of requirements) await admin.getByRole("checkbox", { name }).click();
    await admin.getByRole("button", { name: "Create the visit type" }).click();
    await expect(admin).toHaveURL(/\/client\/visit-types\?done=created$/);
  }

  await admin.goto("/client/refusal-reasons/new");
  await admin.getByLabel("Label", { exact: true }).fill(REASON);
  await admin.getByLabel("Code", { exact: true }).fill("not_expected_today");
  await admin.getByRole("button", { name: "Create the refusal reason" }).click();
  await expect(admin).toHaveURL(/\/client\/refusal-reasons\?done=created$/);

  for (const [name, role, roleBox] of [
    ["E2E host", "host", "Host"],
    ["E2E responsible", "resp", "Site responsible"],
  ]) {
    await admin.goto("/client/accounts/new");
    await admin.getByLabel("Name", { exact: true }).fill(name);
    await admin.getByLabel("Email", { exact: true }).fill(address(role));
    await pickOption(admin, "Site", SITE);
    await admin.getByRole("checkbox", { name: roleBox }).click();
    await admin.getByRole("button", { name: "Send the invitation" }).click();
    await expect(admin).toHaveURL(/\/client\/accounts\?done=invited$/);
  }
  await admin.context().close();
  for (const role of ["rec", "host", "resp"]) {
    const accepted = await acceptInvitation(browser, address(role), PASSWORD);
    await accepted.context().close();
  }
});

test("the host creates two visits for today: a meeting with three visitors and a secure-area visit", async ({ page }) => {
  await signInAs(page, "host");
  await expect(page.locator("a[data-sidebar=menu-button]")).toHaveText(["Visits", "Approvals"]);
  for (const [type, people] of [
    [MEETING, [["ana", "Ana", "Pop", "Acme"], ["bob", "Bob", "Ion", "Acme"], ["dan", "Dan", "Rus", ""]]],
    [SECURE, [["cid", "Cid", "Lungu", "Beta"]]],
  ] as const) {
    await page.goto("/visits/new");
    await pickOption(page, "Visit type", type);
    await page.getByLabel("Purpose").fill(`Visit of run ${RUN}`);
    for (const [index, [key, first, last, company]] of people.entries()) {
      if (index > 0) await page.getByRole("button", { name: "Add a participant" }).click();
      const group = page.getByRole("group", { name: `Participant ${index + 1}`, exact: true });
      await group.getByLabel("Email").fill(visitor(key));
      await group.getByLabel("Email").blur();
      await group.getByLabel("First name").fill(first);
      await group.getByLabel("Last name").fill(last);
      if (company !== "") await group.getByLabel("Company").fill(company);
    }
    await page.getByRole("button", { name: "Create the visit" }).click();
    await expect(page).toHaveURL(/\/visits\?done=created$/);
  }
});

test("J4, J8, K10: reception lands on the board; without a notice nothing goes to the host", async ({ page }) => {
  await signInAs(page, "rec");
  await expect(page).toHaveURL(/\/arrivals$/);
  await expect(page.getByRole("heading", { level: 1, name: "Arrivals today" })).toBeVisible();
  await expect(page.locator("a[data-sidebar=menu-button]")).toHaveText(["Arrivals"]);
  await expect(page.getByText("This client has no privacy notice yet")).toBeVisible();
  await expect(counter(page, "Expected", 4)).toBeVisible();
  const meeting = visitCard(page, MEETING);
  await expect(meeting).toContainText("Host: E2E host");
  for (const name of ["Ana Pop", "Bob Ion", "Dan Rus"]) {
    await expect(row(meeting, name)).toContainText("Expected");
  }
  await expect(page.getByRole("button", { name: "Show the notice" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Notify the host" })).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

test("J1, J3, K9: the client-admin publishes the notice; an unchanged text is refused", async ({ page }) => {
  await signInAs(page, "ca");
  await page.getByRole("link", { name: "Privacy notice", exact: true }).click();
  await expect(page).toHaveURL(/\/client\/privacy-notice$/);
  await expect(page.getByText("No privacy notice yet")).toBeVisible();
  await publish(page, NOTICE_1, 1);
  await expect(page).toHaveURL(/\/client\/privacy-notice\?done=published$/);
  await expect(page.getByText("Version 1 is published.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Version 1" })).toContainText("We keep your name for the visit.");
  await expect(page.getByRole("region", { name: "Version 1" })).toContainText("Current version: 1");
  await expect(page.getByLabel("Text", { exact: true })).toHaveValue(NOTICE_1);
  await page.getByRole("button", { name: "Publish version 2" }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("The text is the same as the current version.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Version 2" })).toHaveCount(0);
});

test("J6, K5, J3: reception shows the notice; a version published meanwhile is refused and shown again", async ({ page, browser }) => {
  await signInAs(page, "rec");
  const meeting = visitCard(page, MEETING);
  await expect(row(meeting, "Ana Pop")).toContainText("Needs privacy notice");
  await row(meeting, "Ana Pop").getByRole("button", { name: "Show the notice" }).click();
  const dialog = page.getByRole("dialog", { name: "Privacy notice, version 1" });
  await expect(dialog).toContainText("We keep your name for the visit.");
  await dialog.getByRole("button", { name: "The visitor has read and accepted it" }).click();
  await expect(page).toHaveURL(/\/arrivals\?done=accepted$/);
  await expect(page.getByText("The privacy notice is accepted.")).toBeVisible();
  await expect(row(meeting, "Ana Pop")).not.toContainText("Needs privacy notice");
  await expect(row(meeting, "Ana Pop").getByRole("button", { name: "Notify the host" })).toBeVisible();

  // Bob's dialog shows version 1 while the client-admin publishes version 2 (K5)
  await row(meeting, "Bob Ion").getByRole("button", { name: "Show the notice" }).click();
  const stale = page.getByRole("dialog", { name: "Privacy notice, version 1" });
  await expect(stale).toBeVisible();
  const admin = await newPage(browser, "ca");
  await publish(admin, NOTICE_2, 2);
  await expect(admin).toHaveURL(/\/client\/privacy-notice\?done=published$/);
  await expect(admin.getByRole("link", { name: "Version 2" })).toBeVisible();
  await admin.context().close();
  await stale.getByRole("button", { name: "The visitor has read and accepted it" }).click();
  await expect(stale.getByText("The privacy notice has a new version.")).toBeVisible();
  await stale.getByRole("button", { name: "Cancel" }).click();

  // J3: a new version is accepted again, also by Ana
  await page.goto("/arrivals");
  for (const name of ["Ana Pop", "Bob Ion"]) {
    await expect(row(meeting, name)).toContainText("Needs privacy notice");
    await row(meeting, name).getByRole("button", { name: "Show the notice" }).click();
    const current = page.getByRole("dialog", { name: "Privacy notice, version 2" });
    await expect(current).toContainText("second version");
    await current.getByRole("button", { name: "The visitor has read and accepted it" }).click();
    await expect(page).toHaveURL(/\/arrivals\?done=accepted$/);
    await expect(current).toBeHidden();
    await expect(row(meeting, name)).not.toContainText("Needs privacy notice");
  }
});

test("J7, J9, K7: reception notifies the host for two chosen visitors; one email, without their names", async ({ page }) => {
  const before = await mailCount(address("host"));
  await signInAs(page, "rec");
  const meeting = visitCard(page, MEETING);
  await expect(meeting.getByRole("button", { name: "Notify the host (0)" })).toBeDisabled();
  await meeting.getByRole("checkbox", { name: "Select Ana Pop" }).click();
  await meeting.getByRole("checkbox", { name: "Select Bob Ion" }).click();
  await expect(meeting.getByText("2 chosen")).toBeVisible();
  await expect(meeting.getByRole("button", { name: "Check in (0)" })).toBeDisabled();
  await meeting.getByRole("button", { name: "Notify the host (2)" }).click();
  await expect(page).toHaveURL(/\/arrivals\?done=notified&until=[0-9]{2}:[0-9]{2}$/);
  await expect(page.getByText(/^The host is notified\. The visitors wait until [0-9]{2}:[0-9]{2}\.$/)).toBeVisible();
  await expect(page.getByText("did not go out")).toHaveCount(0);
  for (const name of ["Ana Pop", "Bob Ion"]) {
    await expect(row(meeting, name)).toContainText(WAIT);
  }
  await expect(row(meeting, "Dan Rus")).toContainText("Needs privacy notice");
  await expect(counter(page, "Waiting", 2)).toBeVisible();
  await expect(counter(page, "Expected", 2)).toBeVisible();

  const mail = await latestMail(address("host"), before + 1);
  expect(mail.subject).toBe(`Visitors are waiting for your approval at ${SITE}`);
  expect(mail.text).toContain("Hello E2E host,");
  expect(mail.text).toMatch(new RegExp(`2 visitors of your visit at ${SITE} have arrived and wait for your approval until [0-9]{2}:[0-9]{2} \\(site time\\)\\.`));
  expect(mail.text).toContain(`Visit type: ${MEETING}`);
  expect(mail.text).toContain("Approve or refuse: http://127.0.0.1:3000/approvals");
  for (const name of ["Ana", "Bob", "Pop", "Ion"]) expect(mail.text).not.toContain(name);
  expect(await mailCount(address("host"))).toBe(before + 1);
});

test("K4: a visit type that needs an identity document is marked and has no action at the desk", async ({ page }) => {
  await signInAs(page, "rec");
  const secure = visitCard(page, SECURE);
  await expect(row(secure, "Cid Lungu")).toContainText("Identity document required: not at this desk yet");
  await expect(secure.getByRole("button")).toHaveCount(0);
  await expect(secure.getByRole("checkbox")).toHaveCount(0);
});

test("J13: the link of the email opens the approvals after sign-in; a foreign return URL goes home", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/approvals");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fapprovals$/);
  await page.getByLabel("Email").fill(address("host"));
  await page.getByLabel("Password").fill("wrong-password-66");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in\?error=failed&next=%2Fapprovals$/);
  await page.getByLabel("Email").fill(address("host"));
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/approvals$/);
  await expect(page.getByRole("heading", { level: 1, name: "Approvals" })).toBeVisible();
  await signOut(page);
  await page.goto("/sign-in?next=//evil.test/approvals");
  await page.getByLabel("Email").fill(address("host"));
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/127\.0\.0\.1:3000\/visits$/);
  await page.context().close();
});

test("J12, K8: the host refuses Bob with a reason and approves all the others who wait", async ({ page }) => {
  await signInAs(page, "host");
  await page.getByRole("link", { name: "Approvals", exact: true }).click();
  const waiting = page.getByRole("region").filter({ hasText: "Ana Pop" }).first();
  await expect(row(waiting, "Ana Pop")).toContainText(WAIT);
  await expect(waiting.getByRole("button", { name: "Approve all waiting (2)" })).toBeVisible();
  await row(waiting, "Bob Ion").getByRole("button", { name: "Refuse Bob Ion" }).click();
  const dialog = page.getByRole("dialog", { name: "Refuse Bob Ion" });
  await dialog.getByRole("button", { name: "Refuse", exact: true }).click();
  await expect(dialog.getByText("Fill in this field.")).toBeVisible();
  await pickOption(page, "Reason", REASON);
  await dialog.getByRole("button", { name: "Refuse", exact: true }).click();
  await expect(page).toHaveURL(/\/approvals\?done=refused$/);
  await page.getByRole("button", { name: "Approve all waiting (1)" }).click();
  await expect(page).toHaveURL(/\/approvals\?done=approved$/);
  await expect(page.getByText("Nobody is waiting")).toBeVisible();
  const decided = page.getByRole("region", { name: /^Decided today: / });
  await expect(row(decided, "Ana Pop")).toContainText("Approved");
  await expect(row(decided, "Bob Ion")).toContainText("Refused");
});

test("J11, K3: reception checks Ana in and out; Bob shows Refused without the reason", async ({ page }) => {
  await signInAs(page, "rec");
  const meeting = visitCard(page, MEETING);
  await expect(row(meeting, "Bob Ion")).toContainText("Refused");
  await expect(page.getByText(REASON)).toHaveCount(0);
  await expect(row(meeting, "Bob Ion").getByRole("button")).toHaveCount(0);
  await expect(row(meeting, "Ana Pop")).toContainText("Approved");
  await row(meeting, "Ana Pop").getByRole("button", { name: "Check in" }).click();
  await expect(page).toHaveURL(/\/arrivals\?done=checkedIn$/);
  await expect(row(meeting, "Ana Pop")).toContainText(/On site since [0-9]{2}:[0-9]{2}/);
  await expect(counter(page, "On site", 1)).toBeVisible();
  await meeting.getByRole("checkbox", { name: "Select Ana Pop" }).click();
  await meeting.getByRole("button", { name: "Check out (1)" }).click();
  await expect(page).toHaveURL(/\/arrivals\?done=checkedOut$/);
  await expect(row(meeting, "Ana Pop")).toContainText("Checked out");
  await expect(counter(page, "On site", 0)).toBeVisible();
});

test("J6, J7, K10: the site-responsible has the board after Visits, shows the notice and notifies the host", async ({ page }) => {
  await signInAs(page, "resp");
  await expect(page.locator("a[data-sidebar=menu-button]")).toHaveText(["Visits", "Arrivals", "Accounts", "Settings"]);
  await page.getByRole("link", { name: "Arrivals", exact: true }).click();
  const meeting = visitCard(page, MEETING);
  await row(meeting, "Dan Rus").getByRole("button", { name: "Show the notice" }).click();
  await page.getByRole("dialog", { name: "Privacy notice, version 2" }).getByRole("button", { name: "The visitor has read and accepted it" }).click();
  await expect(page).toHaveURL(/\/arrivals\?done=accepted$/);
  await row(meeting, "Dan Rus").getByRole("button", { name: "Notify the host" }).click();
  await expect(page).toHaveURL(/\/arrivals\?done=notified/);
  await expect(row(meeting, "Dan Rus")).toContainText(WAIT);
});

test("J8, J12: the board and the approvals are a 404 for the other actors", async ({ page }) => {
  await signInAs(page, "host");
  expect((await page.goto("/arrivals"))?.status()).toBe(404);
  await signOut(page);
  await signInAs(page, "ca");
  expect((await page.goto("/arrivals"))?.status()).toBe(404);
  expect((await page.goto("/approvals"))?.status()).toBe(404);
  await signOut(page);
  await signInAs(page, "rec");
  expect((await page.goto("/approvals"))?.status()).toBe(404);
  expect((await page.goto("/client/privacy-notice"))?.status()).toBe(404);
});
