import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import { inviteLink, mailCount, openClient, seedPassword, signIn, signOut } from "./helpers";

// Step 4a (docs/app.md, L1): the /platform area, the invitation path and the shell, end to end on the
// local stack. Unique addresses per run (L10); the passwords of new accounts are made at run time.
const RUN = Date.now().toString(36);
const address = (role: string) => `e2e+${RUN}-${role}@atrium.test`;
const CLIENT = `E2E ${RUN}`;
const RENAMED = `E2E ${RUN} renamed`;
const PASSWORD = `e2e-${randomUUID()}`;
const PLATFORM_ADMIN = "platform-admin@atrium.test";

test.describe.configure({ mode: "serial" });

test("a platform admin lands on the clients list", async ({ page }) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await expect(page).toHaveURL(/\/platform\/clients$/);
  await expect(page.getByRole("heading", { level: 1, name: "Clients" })).toBeVisible();
  await expect(page.getByTestId("shell-context")).toHaveText("Platform");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Clients");
});

test("a platform admin creates a client with its first client-admin", async ({ page }) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await page.getByRole("link", { name: "New client" }).first().click();
  await expect(page).toHaveURL(/\/platform\/clients\/new$/);

  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page.getByText("Fill in this field.", { exact: true })).toHaveCount(3);

  await page.getByLabel("Client name").fill(CLIENT);
  await page.getByLabel("Client-admin name").fill("E2E client admin");
  await page.getByLabel("Client-admin email").fill("not-an-email");
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page.getByText("Enter a valid email address.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Client name")).toHaveValue(CLIENT);

  await page.getByLabel("Client-admin email").fill(address("ca"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page).toHaveURL(/\/platform\/clients\?done=created$/);
  await expect(page.getByText("The client was created")).toBeVisible();
  await openClient(page, CLIENT);
});

test("the client-admin accepts the invitation and sets a password", async ({ browser }) => {
  const link = await inviteLink(address("ca"));
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(link);
  await expect(page).toHaveURL(/\/set-password$/);
  await expect(page.getByText(address("ca"))).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill("short-pw-11");
  await page.getByLabel("Repeat the password").fill("short-pw-11");
  await page.getByRole("button", { name: "Save the password" }).click();
  await expect(page.getByText("Use at least 12 characters.", { exact: true })).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(`${PASSWORD}x`);
  await page.getByRole("button", { name: "Save the password" }).click();
  await expect(page.getByText("The two passwords are not the same.", { exact: true })).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat the password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save the password" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Individual account", { exact: true })).toBeVisible();
  await expect(page.getByText("Client admin", { exact: true })).toBeVisible();
  await expect(page.getByTestId("shell-context")).toHaveText(`Client: ${CLIENT}`);
  await context.close();
});

test("a used invitation link is refused with one generic message", async ({ page }) => {
  await page.goto(await inviteLink(address("ca")));
  await expect(page).toHaveURL(/\/sign-in\?error=link$/);
  await expect(page.getByText("This link has expired or was already used.")).toBeVisible();
  await page.goto("/auth/confirm?token_hash=not-a-token&type=invite");
  await expect(page).toHaveURL(/\/sign-in\?error=link$/);
});

test("the client-admin signs in with the new password and has no /platform area", async ({ page }) => {
  await signIn(page, address("ca"), PASSWORD);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Individual account", { exact: true })).toBeVisible();
  const response = await page.goto("/platform/clients");
  expect(response?.status()).toBe(404);
  await page.goto("/set-password");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/");
  await signOut(page);
});

test("the platform admin renames the client and invites a second client-admin", async ({ page }) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await openClient(page, CLIENT);
  await page.getByLabel("Client name").fill(RENAMED);
  await page.getByRole("button", { name: "Rename" }).click();
  await expect(page).toHaveURL(/\/platform\/clients\?done=renamed$/);
  await expect(page.getByText("The client was renamed.")).toBeVisible();

  await openClient(page, RENAMED);
  await page.getByLabel("Name", { exact: true }).fill("E2E second admin");
  await page.getByLabel("Email", { exact: true }).fill(address("ca2"));
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page).toHaveURL(/\/platform\/clients\?done=invited$/);
  expect(await inviteLink(address("ca2"))).toContain("/auth/confirm?token_hash=");
});

test("an address that has an account gets the generic message", async ({ page }) => {
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await openClient(page, RENAMED);
  await page.getByLabel("Name", { exact: true }).fill("Taken address");
  await page.getByLabel("Email", { exact: true }).fill("admin-a@atrium.test");
  await page.getByRole("button", { name: "Send the invitation" }).click();
  await expect(page.getByText("This email address cannot be invited.")).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("admin-a@atrium.test");
});

test("M1: a pending invitation is never taken over or deleted", async ({ page, browser }) => {
  const second = `E2E ${RUN} second`;
  await signIn(page, PLATFORM_ADMIN, seedPassword());
  await page.goto("/platform/clients/new");
  await page.getByLabel("Client name").fill(second);
  await page.getByLabel("Client-admin name").fill("Pending elsewhere");
  await page.getByLabel("Client-admin email").fill(address("ca2"));
  await page.getByRole("button", { name: "Create and invite" }).click();
  await expect(page.getByText("This email address cannot be invited.")).toBeVisible();
  await page.goto("/platform/clients");
  await expect(page.getByRole("link", { name: second, exact: true })).toHaveCount(0);

  // GoTrue re-sent the email to the pending account; its newest link still opens that account, with its
  // rows at the first client.
  expect(await mailCount(address("ca2"))).toBe(2);
  const context = await browser.newContext();
  const invitee = await context.newPage();
  await invitee.goto(await inviteLink(address("ca2"), 2));
  await expect(invitee).toHaveURL(/\/set-password$/);
  await invitee.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await invitee.getByLabel("Repeat the password").fill(PASSWORD);
  await invitee.getByRole("button", { name: "Save the password" }).click();
  await expect(invitee.getByTestId("shell-context")).toHaveText(`Client: ${RENAMED}`);
  await context.close();
});
