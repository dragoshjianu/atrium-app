import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  accountNameSchema,
  assignSiteSchema,
  clientAdminSchema,
  newAccountSchema,
  NO_SITE,
  siteRolesSchema,
} from "./accounts";
import { checkbox, fieldErrors, V } from "./fields";

const errorsOf = (schema: z.ZodType, v: unknown) => {
  const r = schema.safeParse(v);
  return r.success ? {} : fieldErrors(r.error);
};

const SITE = "5eed0000-0000-0000-0000-00000000d0a1";
const none = { isResponsible: "", isHost: "", isHse: "" };
const account = { displayName: " Ana Pop ", email: " Ana@Example.TEST ", isClientAdmin: "", siteId: SITE, ...none };

describe("checkbox", () => {
  it("reads a submitted checkbox", () => {
    expect(checkbox.parse("on")).toBe(true);
    expect(checkbox.parse("")).toBe(false);
    expect(checkbox.safeParse("yes").success).toBe(false);
  });
});

describe("newAccountSchema", () => {
  it("accepts a host on a site, trimmed, the email in lower case", () => {
    const r = newAccountSchema.safeParse({ ...account, isHost: "on" });
    expect(r.success && r.data).toEqual({
      displayName: "Ana Pop",
      email: "ana@example.test",
      isClientAdmin: false,
      siteId: SITE,
      isResponsible: false,
      isHost: true,
      isHse: false,
    });
  });

  it("accepts a client-admin without a site", () => {
    const r = newAccountSchema.safeParse({ ...account, isClientAdmin: "on", siteId: NO_SITE });
    expect(r.success && r.data.siteId).toBeNull();
  });

  it("needs a site for an account that is not a client-admin (N2)", () => {
    expect(errorsOf(newAccountSchema, { ...account, siteId: NO_SITE })).toEqual({ siteId: V.siteRequired });
  });

  it("needs a role on a site, and a site for a role", () => {
    expect(errorsOf(newAccountSchema, account)).toEqual({ roles: V.roleRequired });
    expect(errorsOf(newAccountSchema, { ...account, isClientAdmin: "on", siteId: NO_SITE, isHse: "on" })).toEqual({
      roles: V.rolesNeedSite,
    });
  });

  it("refuses a site value that is not an id", () => {
    expect(errorsOf(newAccountSchema, { ...account, isHost: "on", siteId: "A1" })).toEqual({ siteId: V.invalid });
    expect(errorsOf(newAccountSchema, { ...account, isHost: "on", siteId: undefined })).toEqual({
      siteId: V.required,
    });
  });
});

describe("the edit forms", () => {
  it("validate the display name and the flag", () => {
    expect(errorsOf(accountNameSchema, { displayName: "  " })).toEqual({ displayName: V.required });
    expect(clientAdminSchema.parse({ isClientAdmin: "on" })).toEqual({ isClientAdmin: true });
    expect(clientAdminSchema.parse({ isClientAdmin: "" })).toEqual({ isClientAdmin: false });
  });

  it("keep at least one role on a site", () => {
    expect(errorsOf(siteRolesSchema, none)).toEqual({ roles: V.roleRequired });
    expect(siteRolesSchema.parse({ ...none, isResponsible: "on" })).toEqual({
      isResponsible: true,
      isHost: false,
      isHse: false,
    });
  });

  it("assign a site once, with a role (Q2)", () => {
    expect(errorsOf(assignSiteSchema, { siteId: "", ...none, isHost: "on" })).toEqual({ siteId: V.required });
    expect(errorsOf(assignSiteSchema, { siteId: SITE, ...none })).toEqual({ roles: V.roleRequired });
    expect(assignSiteSchema.parse({ siteId: SITE, ...none, isHost: "on" }).siteId).toBe(SITE);
  });
});
