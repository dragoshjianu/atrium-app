import "server-only";

import { getTranslations } from "next-intl/server";

import type { ErrorKey } from "./errors";
import type { FormState, ValidationKey } from "./fields";

// Builds the state a form shows after a failed submit, with the catalog keys translated (L3, C3).
export async function failedForm(
  values: Record<string, string>,
  fieldKeys: Record<string, ValidationKey>,
  messageKey: ErrorKey | null = null,
): Promise<FormState> {
  const t = await getTranslations();
  const errors: Record<string, string> = {};
  for (const [field, key] of Object.entries(fieldKeys)) {
    errors[field] = t(key);
  }
  return { errors, message: messageKey === null ? null : t(messageKey), values };
}
