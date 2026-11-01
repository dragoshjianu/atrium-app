import { readFileSync } from "node:fs";

import { expect, type Browser, type Page } from "@playwright/test";

// Helpers of the end-to-end specs (docs/app.md, L10).

// The Mailpit of the local stack (E5).
const MAILPIT = "http://127.0.0.1:54324";

type Summary = { ID: string };

async function search(to: string): Promise<Summary[]> {
  const query = encodeURIComponent(`to:"${to}"`);
  const response = await fetch(`${MAILPIT}/api/v1/search?query=${query}`);
  if (!response.ok) throw new Error(`Mailpit search: HTTP ${response.status}`);
  const body = (await response.json()) as { messages?: Summary[] };
  return body.messages ?? [];
}

// The number of emails sent to an address.
export async function mailCount(to: string): Promise<number> {
  return (await search(to)).length;
}

// The /auth/confirm link of the newest email to an address, once there are at least `count` of them.
export async function inviteLink(to: string, count = 1): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const messages = await search(to);
    if (messages.length >= count) {
      const response = await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`);
      const message = (await response.json()) as { HTML: string };
      const match = message.HTML.match(/href="([^"]*\/auth\/confirm\?[^"]*)"/);
      if (match === null) throw new Error(`no /auth/confirm link in the email to ${to}`);
      return match[1].replace(/&amp;/g, "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`no invitation email to ${to}`);
}

// The subject and the plain text of the newest email to an address, once there are at least `count` of them (Y12).
export async function latestMail(to: string, count: number): Promise<{ subject: string; text: string }> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const messages = await search(to);
    if (messages.length >= count) {
      const response = await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`);
      const message = (await response.json()) as { Subject: string; Text: string };
      return { subject: message.Subject, text: message.Text };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`fewer than ${count} emails to ${to}`);
}

// The seed accounts sign in locally with the password in the header of supabase/seed.sql; it is read from
// there, not copied into the specs.
export function seedPassword(): string {
  const seed = readFileSync("supabase/seed.sql", "utf8");
  const match = seed.match(/signs in locally with the password: (\S+)/);
  if (match === null) throw new Error("no seed password in supabase/seed.sql");
  return match[1];
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/sign-in/);
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
}

// The clients list is ordered by name, 25 per page: walk the pages until the client shows.
export async function openClient(page: Page, name: string) {
  for (let p = 1; p <= 40; p++) {
    await page.goto(`/platform/clients?page=${p}`);
    const link = page.getByRole("link", { name, exact: true });
    if ((await link.count()) > 0) {
      await link.click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      return;
    }
    if (!page.url().includes(`page=${p}`) || (await page.getByRole("row").count()) === 0) break;
  }
  throw new Error(`client not listed: ${name}`);
}

// Opens an invitation link in a new browser context and sets the password (E4); returns the signed-in page.
export async function acceptInvitation(browser: Browser, to: string, password: string, count = 1): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(await inviteLink(to, count));
  await expect(page).toHaveURL(/\/set-password$/);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Repeat the password").fill(password);
  await page.getByRole("button", { name: "Save the password" }).click();
  await expect(page).not.toHaveURL(/\/set-password$/);
  return page;
}

// Chooses an option of a Base UI select by the label of its field.
export async function pickOption(page: Page, label: string, option: string) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

// Types into the time zone combobox and chooses the zone.
export async function pickTimeZone(page: Page, zone: string) {
  const input = page.getByLabel("Time zone", { exact: true });
  await input.fill(zone);
  await page.getByRole("option", { name: zone, exact: true }).click();
  await expect(input).toHaveValue(zone);
}
