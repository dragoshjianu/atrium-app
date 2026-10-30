"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { CLIENT_REFUSAL_REASONS_PATH } from "@/lib/auth/nav";
import { REASON_FIELDS, reasonSchema } from "@/lib/validation/catalogs";
import { deleteErrorKey, E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, rowId, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

// The label and the state of a refusal reason: one-row edit through the column grants and RLS
// (host_refusal_reasons_update; docs/app.md, E1, U3). The code is not in the update grant.
export async function updateReasonAction(reasonId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, REASON_FIELDS);
  if (!rowId.safeParse(reasonId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = reasonSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase
    .from("host_refusal_reasons")
    .update({ label: parsed.data.label, is_active: parsed.data.isActive })
    .eq("id", reasonId)
    .select("id");
  if (error !== null) {
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  if (data.length === 0) {
    return failedForm(values, {}, E.notFound);
  }
  redirect(`${CLIENT_REFUSAL_REASONS_PATH}?done=updated`);
}

// The delete of a refusal reason (host_refusal_reasons_delete; U5): the RESTRICT foreign key of participant_refusals
// refuses a used one (23503).
export async function deleteReasonAction(reasonId: string): Promise<FormState> {
  if (!rowId.safeParse(reasonId).success) {
    return failedForm({}, {}, E.notFound);
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase.from("host_refusal_reasons").delete().eq("id", reasonId).select("id");
  if (error !== null) {
    return failedForm({}, {}, deleteErrorKey(error.code));
  }
  if (data.length === 0) {
    return failedForm({}, {}, E.notFound);
  }
  redirect(`${CLIENT_REFUSAL_REASONS_PATH}?done=deleted`);
}
