// Forms of the visit types and the refusal reasons of a client (docs/app.md, E1, U3 to U5; docs/schema/visitors.md).
// Pure, so that Vitest covers them.

import { z } from "zod";

import { checkbox, requiredText, V } from "./fields";
import { CODE_MAX, NAME_MAX } from "./limits";

// The code of a catalog entry (U3): lower case letters, digits and underscores, starting with a letter, as in the
// seed (`not_expected`); unique per client and fixed after insert. The database has no CHECK on its format, so
// this rule is the app's.
export const CODE_PATTERN = /^[a-z][a-z0-9_]*$/;

export const catalogCode = z
  .string({ error: V.required })
  .trim()
  .min(1, { error: V.required })
  .max(CODE_MAX, { error: V.tooLong })
  .regex(CODE_PATTERN, { error: V.code });

export const ZONES = ["office", "gate"] as const;
export type Zone = (typeof ZONES)[number];

// The required fields of a visit type (U4), form name to column.
export const REQUIREMENTS = {
  requiresEmail: "requires_email",
  requiresPhone: "requires_phone",
  requiresCompany: "requires_company",
  requiresVehiclePlate: "requires_vehicle_plate",
  requiresIdentityDocument: "requires_identity_document",
} as const;
export type Requirement = keyof typeof REQUIREMENTS;
export const REQUIREMENT_FIELDS = Object.keys(REQUIREMENTS) as Requirement[];

const requirementFlags = {
  requiresEmail: checkbox,
  requiresPhone: checkbox,
  requiresCompany: checkbox,
  requiresVehiclePlate: checkbox,
  requiresIdentityDocument: checkbox,
};

type RequirementColumns = { [K in Requirement as (typeof REQUIREMENTS)[K]]: boolean };

// The requires_* columns from the parsed flags.
export function requirementColumns(flags: Record<Requirement, boolean>): RequirementColumns {
  return {
    requires_email: flags.requiresEmail,
    requires_phone: flags.requiresPhone,
    requires_company: flags.requiresCompany,
    requires_vehicle_plate: flags.requiresVehiclePlate,
    requires_identity_document: flags.requiresIdentityDocument,
  };
}

// The required fields a visit type row sets, in the order of the form.
export function requirementsOf(row: RequirementColumns): Requirement[] {
  return REQUIREMENT_FIELDS.filter((field) => row[REQUIREMENTS[field]]);
}

// A new visit type: code and zone are chosen once (visit_types_insert; the trigger keeps them).
export const newVisitTypeSchema = z.object({
  code: catalogCode,
  label: requiredText(NAME_MAX),
  zone: z.enum(ZONES, { error: V.required }),
  ...requirementFlags,
});
export const NEW_VISIT_TYPE_FIELDS = ["code", "label", "zone", ...REQUIREMENT_FIELDS] as const;

// An edit: the label, the state and the required fields (the update grant of unit 5).
export const visitTypeSchema = z.object({
  label: requiredText(NAME_MAX),
  isActive: checkbox,
  ...requirementFlags,
});
export const VISIT_TYPE_FIELDS = ["label", "isActive", ...REQUIREMENT_FIELDS] as const;

// A new refusal reason, and an edit of its label and state.
export const newReasonSchema = z.object({ code: catalogCode, label: requiredText(NAME_MAX) });
export const NEW_REASON_FIELDS = ["code", "label"] as const;

export const reasonSchema = z.object({ label: requiredText(NAME_MAX), isActive: checkbox });
export const REASON_FIELDS = ["label", "isActive"] as const;
