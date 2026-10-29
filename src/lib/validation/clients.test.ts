import { describe, expect, it } from "vitest";
import type { z } from "zod";

import { inviteClientAdminSchema, newClientSchema, renameClientSchema } from "./clients";
import { fieldErrors, formValues, pageNumber, pickKey, V } from "./fields";

const errorsOf = (schema: z.ZodType, v: unknown) => {
  const r = schema.safeParse(v);
  return r.success ? {} : fieldErrors(r.error);
};

describe("newClientSchema", () => {
  it("accepts a client with its first client-admin, trimmed, the email in lower case", () => {
    const r = newClientSchema.safeParse({
      name: "  Acme Site Services ",
      adminDisplayName: " Ana Pop ",
      adminEmail: " Ana.Pop@Example.TEST ",
    });
    expect(r.success && r.data).toEqual({
      name: "Acme Site Services",
      adminDisplayName: "Ana Pop",
      adminEmail: "ana.pop@example.test",
    });
  });

  it("refuses blank and missing fields with the required key", () => {
    expect(errorsOf(newClientSchema, { name: "   ", adminDisplayName: "", adminEmail: " " })).toEqual({
      name: V.required,
      adminDisplayName: V.required,
      adminEmail: V.required,
    });
    expect(errorsOf(newClientSchema, {})).toEqual({
      name: V.required,
      adminDisplayName: V.required,
      adminEmail: V.required,
    });
  });

  it("refuses an invalid email and a name over 200 characters", () => {
    expect(errorsOf(newClientSchema, { name: "x".repeat(201), adminDisplayName: "A", adminEmail: "not-an-email" })).toEqual({
      name: V.tooLong,
      adminEmail: V.email,
    });
    expect(errorsOf(newClientSchema, { name: "x".repeat(200), adminDisplayName: "A", adminEmail: "a@b.test" })).toEqual({});
  });
});

describe("renameClientSchema and inviteClientAdminSchema", () => {
  it("apply the same field rules", () => {
    expect(errorsOf(renameClientSchema, { name: " " })).toEqual({ name: V.required });
    expect(errorsOf(inviteClientAdminSchema, { displayName: "B", email: "b@" })).toEqual({ email: V.email });
    expect(errorsOf(inviteClientAdminSchema, { displayName: "B", email: "b@c.test" })).toEqual({});
  });
});

describe("form helpers", () => {
  it("formValues returns the listed text fields, empty when missing", () => {
    const fd = new FormData();
    fd.set("name", "Acme");
    expect(formValues(fd, ["name", "email"])).toEqual({ name: "Acme", email: "" });
  });

  it("pickKey accepts only a key of the fixed set", () => {
    expect(pickKey("created", ["created", "renamed"] as const)).toBe("created");
    expect(pickKey("<script>", ["created"] as const)).toBeNull();
    expect(pickKey(["created"], ["created"] as const)).toBeNull();
    expect(pickKey(undefined, ["created"] as const)).toBeNull();
  });

  it("pageNumber reads a positive integer, 1 otherwise", () => {
    expect(pageNumber("3")).toBe(3);
    expect(pageNumber("0")).toBe(1);
    expect(pageNumber("-2")).toBe(1);
    expect(pageNumber("2.5")).toBe(1);
    expect(pageNumber("9999999")).toBe(1);
    expect(pageNumber(["2"])).toBe(1);
    expect(pageNumber(undefined)).toBe(1);
  });
});
