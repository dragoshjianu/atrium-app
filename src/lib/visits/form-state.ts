import "server-only";

import { getTranslations } from "next-intl/server";

import { E, type VisitError } from "@/lib/validation/errors";
import type { FormState, ValidationKey } from "@/lib/validation/fields";

const REQUIREMENTS = {
  email: "visits.requirements.email",
  phone: "visits.requirements.phone",
  company: "visits.requirements.company",
  vehicle_plate: "visits.requirements.vehicle_plate",
} as const;

// The state of a visit form after a failed submit (docs/app.md, X5, X6): the field errors, and the message of an error
// that has no field, with the fields of the Y8 message translated.
export async function visitFailed(
  values: Record<string, string>,
  fieldKeys: Record<string, ValidationKey>,
  error: VisitError | null = null,
): Promise<FormState> {
  const t = await getTranslations();
  const errors: Record<string, string> = {};
  for (const [field, key] of Object.entries(fieldKeys)) {
    errors[field] = t(key);
  }
  let message: string | null = null;
  if (error !== null) {
    message =
      error.key === E.typeRequires
        ? t(E.typeRequires, {
            fields: error.missing
              .map((f) => (f in REQUIREMENTS ? t(REQUIREMENTS[f as keyof typeof REQUIREMENTS]) : f))
              .join(", "),
          })
        : t(error.key);
  }
  return { errors, message, values };
}

// The error of a database write on a visit form: on its field when the form has it, otherwise as the form message.
export function placeError(error: VisitError, fieldOf: (field: string) => string | null): {
  fieldKeys: Record<string, ValidationKey>;
  formError: VisitError | null;
} {
  const field = error.field === null ? null : fieldOf(error.field);
  if (field === null) return { fieldKeys: {}, formError: error };
  return { fieldKeys: { [field]: error.key as ValidationKey }, formError: null };
}
