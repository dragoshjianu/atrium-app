import { describe, expect, it } from "vitest";

import {
  catalogCode,
  newReasonSchema,
  newVisitTypeSchema,
  reasonSchema,
  requirementColumns,
  requirementsOf,
  visitTypeSchema,
} from "./catalogs";
import { fieldErrors, V } from "./fields";

const flags = { requiresEmail: "on", requiresPhone: "", requiresCompany: "on", requiresVehiclePlate: "", requiresIdentityDocument: "" };

describe("catalogCode", () => {
  it("accepts the codes of the seed (U3)", () => {
    for (const code of ["visitor", "interview", "not_expected", "wrong_day", "a1"]) {
      expect(catalogCode.safeParse(code).success).toBe(true);
    }
    expect(catalogCode.parse("  courier ")).toBe("courier");
  });

  it("refuses upper case, spaces, a leading digit or underscore, and more than 40 characters", () => {
    for (const code of ["Courier", "wrong day", "1st", "_x", "curier-ă", "a".repeat(41)]) {
      expect(catalogCode.safeParse(code).success).toBe(false);
    }
    expect(catalogCode.safeParse("a".repeat(40)).success).toBe(true);
  });
});

describe("newVisitTypeSchema", () => {
  it("parses a new type with its zone and required fields", () => {
    const parsed = newVisitTypeSchema.parse({ code: "interview", label: " Interview candidate ", zone: "office", ...flags });
    expect(parsed).toMatchObject({ code: "interview", label: "Interview candidate", zone: "office" });
    expect(requirementColumns(parsed)).toEqual({
      requires_email: true,
      requires_phone: false,
      requires_company: true,
      requires_vehicle_plate: false,
      requires_identity_document: false,
    });
  });

  it("gives the field messages of the form", () => {
    const result = newVisitTypeSchema.safeParse({ code: "Bad Code", label: "", zone: "", ...flags });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrors(result.error)).toEqual({ code: V.code, label: V.required, zone: V.required });
    }
    expect(newVisitTypeSchema.safeParse({ code: "x", label: "X", zone: "lobby", ...flags }).success).toBe(false);
  });
});

describe("the edit schemas", () => {
  it("parse the label, the state and the required fields", () => {
    expect(visitTypeSchema.parse({ label: "Delivery", isActive: "", ...flags })).toMatchObject({
      label: "Delivery",
      isActive: false,
      requiresEmail: true,
    });
    expect(reasonSchema.parse({ label: "Wrong day", isActive: "on" })).toEqual({ label: "Wrong day", isActive: true });
    expect(newReasonSchema.parse({ code: "wrong_day", label: "Wrong day" })).toEqual({ code: "wrong_day", label: "Wrong day" });
  });
});

describe("requirementsOf", () => {
  it("lists the required fields a row sets, in the order of the form", () => {
    expect(
      requirementsOf({
        requires_email: false,
        requires_phone: true,
        requires_company: true,
        requires_vehicle_plate: false,
        requires_identity_document: true,
      }),
    ).toEqual(["requiresPhone", "requiresCompany", "requiresIdentityDocument"]);
  });
});
