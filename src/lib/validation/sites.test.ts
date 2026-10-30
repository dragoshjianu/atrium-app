import { describe, expect, it } from "vitest";
import type { z } from "zod";

import { fieldErrors, V } from "./fields";
import { newSiteSchema, sharedInviteSchema, siteSchema } from "./sites";
import { TIME_ZONES } from "./time-zones";

const errorsOf = (schema: z.ZodType, v: unknown) => {
  const r = schema.safeParse(v);
  return r.success ? {} : fieldErrors(r.error);
};

const site = { name: " Brussels office ", address: " Example street 1 ", timeZone: "Europe/Brussels" };

describe("TIME_ZONES", () => {
  it("is sorted, without duplicates and without the legacy names", () => {
    expect([...TIME_ZONES].sort()).toEqual(TIME_ZONES);
    expect(new Set(TIME_ZONES).size).toBe(TIME_ZONES.length);
    expect(TIME_ZONES).toContain("Europe/Kyiv");
    expect(TIME_ZONES).toContain("Asia/Kolkata");
    expect(TIME_ZONES).not.toContain("Europe/Kiev");
    expect(TIME_ZONES).not.toContain("Asia/Calcutta");
  });
});

describe("siteSchema", () => {
  it("accepts a site, trimmed", () => {
    const r = siteSchema.safeParse(site);
    expect(r.success && r.data).toEqual({
      name: "Brussels office",
      address: "Example street 1",
      timeZone: "Europe/Brussels",
    });
  });

  it("refuses blank fields and a time zone outside the list", () => {
    expect(errorsOf(siteSchema, { name: " ", address: "", timeZone: "" })).toEqual({
      name: V.required,
      address: V.required,
      timeZone: V.required,
    });
    expect(errorsOf(siteSchema, { ...site, timeZone: "Europe/Kiev" })).toEqual({ timeZone: V.timeZone });
    expect(errorsOf(siteSchema, { ...site, timeZone: "Mars/Olympus" })).toEqual({ timeZone: V.timeZone });
  });

  it("refuses an address over 500 characters", () => {
    expect(errorsOf(siteSchema, { ...site, address: "x".repeat(501) })).toEqual({ address: V.tooLong });
  });
});

describe("newSiteSchema", () => {
  it("accepts the emails of the two shared accounts, in lower case", () => {
    const r = newSiteSchema.safeParse({ ...site, receptionEmail: "Desk@Example.TEST", securityEmail: "gate@example.test" });
    expect(r.success && r.data.receptionEmail).toBe("desk@example.test");
  });

  it("refuses the same address for both accounts", () => {
    expect(
      errorsOf(newSiteSchema, { ...site, receptionEmail: "Desk@example.test", securityEmail: " desk@EXAMPLE.test" }),
    ).toEqual({ securityEmail: V.sameEmail });
  });

  it("refuses missing emails", () => {
    expect(errorsOf(newSiteSchema, site)).toEqual({ receptionEmail: V.required, securityEmail: V.required });
  });
});

describe("sharedInviteSchema", () => {
  it("accepts one email", () => {
    expect(errorsOf(sharedInviteSchema, { email: "not-an-email" })).toEqual({ email: V.email });
    expect(sharedInviteSchema.safeParse({ email: "Desk@Example.test" }).success).toBe(true);
  });
});
