import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import { acceptInvitation, latestMail, mailCount, pickOption, pickTimeZone, seedPassword, signIn, signOut } from "./helpers";

// Step 6a (docs/app.md, Y4 to Y15, X1 to X12): scheduled visits end to end on the local stack, with the emails read in
// Mailpit. The run creates its own client, site, visit types and accounts; unique addresses per run (L10).
const RUN = Date.now().toString(36);
const address = (role: string) => `e2e+${RUN}-${role}@atrium.test`;
const visitor = (name: string) => `e2e+${RUN}-${name}@example.test`;
const CLIENT = `E2E ${RUN} visits`;
const SITE = `Site ${RUN}`;
const ADDRESS = "Example street 64, Mons";
const PASSWORD = `e2e-${randomUUID()}`;
const PLATFORM_ADMIN = "platform-admin@atrium.test";
const TAKEN = "admin-a@atrium.test";
const MEETING = "E2E meeting";
const CONTRACTOR = "E2E contractor";
const PHONE = "+32 470 00 00 64";

test.describe.configure({ mode: "serial" });

const row = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });
const participant = (page: Page, n: number) => page.getByRole("group", { name: `Participant ${n}`, exact: true });

// The visit ids, read from the list as each visit is opened.
const visits: Record<string, string> = {};

async function signInAs(page: Page, role: string) {
  await signIn(page, address(role), PASSWORD);
}

async function fillParticipant(page: Page, n: number, p: { email?: string; first?: string; last?: string; company?: string; phone?: string }) {
  const group = participant(page, n);
  if (p.email !== undefined) {
    await group.getByLabel("Email").fill(p.email);
    await group.getByLabel("Email").blur();
  }
  if (p.first !== undefined) await group.getByLabel("First name").fill(p.first);
  if (p.last !== undefined) await group.getByLabel("Last name").fill(p.last);
  if (p.company !== undefined) await group.getByLabel("Company").fill(p.company);
  if (p.phone !== undefined) await group.getByLabel("Phone").fill(p.phone);
}

// Opens the visit of the list row that has all the texts, and records its id.
async function openVisit(page: Page, key: string, texts: string[]) {
  await page.goto("/visits");
  let target = page.getByRole("row");
  for (const text of texts) target = target.filter({ hasText: text });
  await expect(target).toHaveCount(1);
  await target.getByRole("link").click();
  await expect(page).toHaveURL(/\/visits\/[0-9a-f-]{36}$/);
  visits[key] = page.url().split("/").pop() ?? "";
}

test("the client of the run: a site, two visit types, two hosts and a site-responsible", async ({ page, browser }) => {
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
  await admin.getByLabel("Address").fill(ADDRESS);
  await pickTimeZone(admin, "Europe/Brussels");
  await admin.getByLabel("Reception account email").fill(address("rec"));
  await admin.getByLabel("Security account email").fill(TAKEN);
  await admin.getByRole("button", { name: "Create and invite" }).click();
  await expect(admin).toHaveURL(/\/client\/sites\?done=createdIncomplete$/);

  for (const [label, requirements] of [
    [MEETING, []],
    [CONTRACTOR, ["Phone", "Company"]],
  ] as const) {
    await admin.goto("/client/visit-types/new");
    await admin.getByLabel("Label").fill(label);
    await admin.getByLabel("Code").fill(label.toLowerCase().replace(/[^a-z]+/g, "_"));
    await pickOption(admin, "Zone", "Office");
    for (const name of requirements) await admin.getByRole("checkbox", { name }).click();
    await admin.getByRole("button", { name: "Create the visit type" }).click();
    await expect(admin).toHaveURL(/\/client\/visit-types\?done=created$/);
  }

  for (const [name, role, roleBox] of [
    ["E2E host one", "host1", "Host"],
    ["E2E host two", "host2", "Host"],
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
  for (const role of ["host1", "host2", "resp"]) {
    const accepted = await acceptInvitation(browser, address(role), PASSWORD);
    await accepted.context().close();
  }
});

test("Y4: a host lands on the visits; the actors outside Y4 get a 404", async ({ page }) => {
  await signInAs(page, "host1");
  await expect(page).toHaveURL(/\/visits$/);
  await expect(page.getByRole("heading", { level: 1, name: "Visits" })).toBeVisible();
  await expect(page.getByText("No visits yet")).toBeVisible();
  await signOut(page);
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  expect((await page.goto("/visits"))?.status()).toBe(404);
});

test("Y10, Y12: a host creates a visit with two participants, and the one with an email gets the invitation", async ({ page }) => {
  await signInAs(page, "host1");
  await page.getByRole("link", { name: "New visit" }).first().click();
  await expect(page.getByText("E2E host one", { exact: true })).toBeVisible();
  await pickOption(page, "Visit type", MEETING);
  await page.getByLabel("Purpose").fill("Quarterly review, confidential");
  await page.getByLabel("Start time").fill("09:00");
  await page.getByLabel("End time").fill("11:00");
  await fillParticipant(page, 1, { email: visitor("ana"), first: "Ana", last: "Pop", company: "Old company", phone: PHONE });
  await page.getByRole("button", { name: "Add a participant" }).click();
  await fillParticipant(page, 2, { email: visitor("ana").toUpperCase() + " ", first: "Ana", last: "Again" });
  await page.getByRole("button", { name: "Create the visit" }).click();
  // the same email twice in one form (Y10), compared as the database does
  await expect(participant(page, 2).getByText("This email is already in the form.")).toBeVisible();
  await expect(participant(page, 1).getByLabel("First name")).toHaveValue("Ana");
  await participant(page, 2).getByLabel("Email").fill("");
  await fillParticipant(page, 2, { first: "Eva", last: "Ion" });
  await page.getByRole("button", { name: "Create the visit" }).click();
  await expect(page).toHaveURL(/\/visits\?done=created$/);
  await expect(page.getByText("The visit is created.")).toBeVisible();
  await expect(page.getByText(/did not go out/)).toHaveCount(0);
  await expect(row(page, MEETING)).toContainText("2 participants");

  const mail = await latestMail(visitor("ana"), 1);
  expect(mail.subject).toBe(`Your visit to ${SITE} (${CLIENT})`);
  expect(mail.text).toContain("Hello Ana,");
  expect(mail.text).toContain(`Address: ${ADDRESS}`);
  expect(mail.text).toContain("Times: 09:00 to 11:00 (site time)");
  expect(mail.text).toContain("Host: E2E host one");
  expect(mail.text).toContain(`privacy notice of ${CLIENT}`);
  expect(mail.text).not.toContain("Quarterly review");
  // the host created it: no email to him beyond his invitation
  expect(await mailCount(address("host1"))).toBe(1);
  await openVisit(page, "first", [MEETING, "2 participants"]);
  await expect(row(page, "Eva Ion")).toContainText("Expected");
});

test("Y6, X4, X5: the autofill on a second visit, and the fields a visit type requires", async ({ page }) => {
  await signInAs(page, "host1");
  await page.goto("/visits/new");
  await pickOption(page, "Visit type", CONTRACTOR);
  await expect(page.getByText("This visit type requires: phone, company.")).toBeVisible();
  await page.getByLabel("Purpose").fill("Maintenance");
  await fillParticipant(page, 1, { email: ` ${visitor("ana").toUpperCase()}` });
  const ana = participant(page, 1);
  await expect(ana.getByLabel("First name")).toHaveValue("Ana");
  await expect(ana.getByLabel("Last name")).toHaveValue("Pop");
  await expect(ana.getByLabel("First name")).toHaveAttribute("readonly", "");
  await expect(ana.getByLabel("Phone")).toHaveValue(PHONE);
  await expect(ana.getByLabel("Company")).toHaveValue("Old company");
  await expect(ana.getByText("Known visitor")).toBeVisible();
  await ana.getByLabel("Company").fill("");
  await page.getByRole("button", { name: "Add a participant" }).click();
  await fillParticipant(page, 2, { first: "Ion", last: "Nou", company: "Acme" });
  await page.getByRole("button", { name: "Create the visit" }).click();
  await expect(ana.getByText("The visit type requires this field.")).toBeVisible();
  await expect(participant(page, 2).getByLabel("Phone")).toHaveAttribute("aria-invalid", "true");
  await expect(ana.getByLabel("Phone")).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Remove participant 2" }).click();
  await ana.getByLabel("Company").fill("New company");
  await page.getByRole("button", { name: "Create the visit" }).click();
  await expect(page).toHaveURL(/\/visits\?done=created$/);
  const mail = await latestMail(visitor("ana"), 2);
  expect(mail.subject).toBe(`Your visit to ${SITE} (${CLIENT})`);
  expect(mail.text).toContain("Times: No set times");
  await openVisit(page, "second", [CONTRACTOR]);
  await expect(row(page, "Ana Pop")).toContainText("New company");
});

test("Y12: a client-admin creates a visit for the host, who gets his email", async ({ page }) => {
  await signInAs(page, "ca");
  await page.goto("/visits/new");
  await page.getByRole("link", { name: SITE, exact: true }).click();
  await pickOption(page, "Host", "E2E host one");
  await pickOption(page, "Visit type", MEETING);
  await page.getByLabel("Purpose").fill("Supplier audit");
  await fillParticipant(page, 1, { first: "Bob", last: "Lee" });
  await page.getByRole("button", { name: "Create the visit" }).click();
  await expect(page).toHaveURL(/\/visits\?done=created$/);
  const mail = await latestMail(address("host1"), 2);
  expect(mail.subject).toBe(`E2E client admin created a visit for you at ${SITE}`);
  expect(mail.text).toContain(`Visit type: ${MEETING}`);
  expect(mail.text).toContain("Participants: 1");
  expect(mail.text).not.toContain("Bob");
  await openVisit(page, "byAdmin", [MEETING, "1 participant"]);
});

test("Y12, X9: a site-responsible changes the host, and both hosts get theirs", async ({ page }) => {
  await signInAs(page, "resp");
  await page.goto(`/visits/${visits.byAdmin}`);
  await pickOption(page, "Host", "E2E host two");
  await page.getByRole("button", { name: "Save the visit" }).click();
  await expect(page).toHaveURL(new RegExp(`/visits/${visits.byAdmin}\\?done=updated$`));
  const removed = await latestMail(address("host1"), 3);
  expect(removed.subject).toBe(`You are no longer the host of a visit at ${SITE}`);
  expect(removed.text).toContain("E2E responsible made someone else the host");
  const assigned = await latestMail(address("host2"), 2);
  expect(assigned.subject).toBe(`E2E responsible made you the host of a visit at ${SITE}`);
});

test("X1, X3: another host's visit is a 404; a client-admin sees one he did not create read-only", async ({ page }) => {
  await signInAs(page, "host1");
  expect((await page.goto(`/visits/${visits.byAdmin}`))?.status()).toBe(404);
  expect((await page.goto(`/visits/${visits.byAdmin}/participants/new`))?.status()).toBe(404);
  await page.goto("/visits");
  await expect(page.getByRole("row")).toHaveCount(3);

  await signOut(page);
  await signInAs(page, "host2");
  expect((await page.goto(`/visits/${visits.first}`))?.status()).toBe(404);
  await page.goto(`/visits/${visits.byAdmin}`);
  await expect(page.getByText("You are the host of this visit;")).toBeVisible();

  await signOut(page);
  await signInAs(page, "ca");
  await page.goto(`/visits/${visits.first}`);
  await expect(page.getByText("only its editors can change it")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save the visit" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel the visit" })).toHaveCount(0);
});

test("X9: the host moves his visit; the visitor gets the update and the host nothing", async ({ page }) => {
  await signInAs(page, "host1");
  await page.goto(`/visits/${visits.second}`);
  const start = await page.getByLabel("Start date").inputValue();
  const next = new Date(`${start}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  await page.getByLabel("End date").fill(next.toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Save the visit" }).click();
  await expect(page).toHaveURL(/\?done=updated$/);
  const mail = await latestMail(visitor("ana"), 3);
  expect(mail.subject).toBe(`Your visit to ${SITE} has changed`);
  expect(await mailCount(address("host1"))).toBe(3);
});

test("X7, Y11: the cancellations; a cancelled participant cannot be added again", async ({ page }) => {
  await signInAs(page, "host1");
  await page.goto(`/visits/${visits.first}`);
  await row(page, "Ana Pop").getByRole("button", { name: "Cancel participation" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel participation" }).click();
  await expect(page).toHaveURL(/\?done=participantCancelled$/);
  await expect(row(page, "Ana Pop")).toContainText("Cancelled");
  const cancelled = await latestMail(visitor("ana"), 4);
  expect(cancelled.subject).toBe(`Your visit to ${SITE} is cancelled`);

  await page.getByRole("link", { name: "Add a participant" }).click();
  await fillParticipant(page, 1, { email: visitor("ana") });
  await expect(participant(page, 1).getByLabel("First name")).toHaveValue("Ana");
  await page.getByRole("button", { name: "Add the participant" }).click();
  await expect(page.getByText("A cancelled participant cannot be added again.")).toBeVisible();

  await signOut(page);
  await signInAs(page, "ca");
  await page.goto(`/visits/${visits.byAdmin}`);
  await page.getByRole("button", { name: "Cancel the visit" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel the visit" }).click();
  await expect(page).toHaveURL(/\?done=cancelled$/);
  await expect(page.getByText("Cancelled by E2E client admin")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save the visit" })).toHaveCount(0);
  await expect(row(page, "Bob Lee")).toContainText("Cancelled");
  const host = await latestMail(address("host2"), 3);
  expect(host.subject).toBe(`E2E client admin cancelled your visit at ${SITE}`);
  await page.goto("/visits");
  await expect(row(page, "E2E host two")).toContainText("Cancelled");
});
