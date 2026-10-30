"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { CLIENT_VISIT_TYPES_PATH } from "@/lib/auth/nav";
import { requirementColumns, VISIT_TYPE_FIELDS, visitTypeSchema } from "@/lib/validation/catalogs";
import { deleteErrorKey, E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, rowId, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

// The label, the state and the required fields of a visit type: one-row edit through the column grants and RLS
// (visit_types_update; docs/app.md, E1, U4). Code and zone are not in the update grant.
export async function updateVisitTypeAction(typeId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, VISIT_TYPE_FIELDS);
  if (!rowId.safeParse(typeId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = visitTypeSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase
    .from("visit_types")
    .update({ label: parsed.data.label, is_active: parsed.data.isActive, ...requirementColumns(parsed.data) })
    .eq("id", typeId)
    .select("id");
  if (error !== null) {
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  if (data.length === 0) {
    return failedForm(values, {}, E.notFound);
  }
  redirect(`${CLIENT_VISIT_TYPES_PATH}?done=updated`);
}

// The delete of a visit type (visit_types_delete; U5): the RESTRICT foreign key of visits refuses a used one (23503).
export async function deleteVisitTypeAction(typeId: string): Promise<FormState> {
  if (!rowId.safeParse(typeId).success) {
    return failedForm({}, {}, E.notFound);
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase.from("visit_types").delete().eq("id", typeId).select("id");
  if (error !== null) {
    return failedForm({}, {}, deleteErrorKey(error.code));
  }
  if (data.length === 0) {
    return failedForm({}, {}, E.notFound);
  }
  redirect(`${CLIENT_VISIT_TYPES_PATH}?done=deleted`);
}
