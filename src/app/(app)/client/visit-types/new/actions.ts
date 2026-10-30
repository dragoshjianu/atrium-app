"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { CLIENT_VISIT_TYPES_PATH } from "@/lib/auth/nav";
import { NEW_VISIT_TYPE_FIELDS, newVisitTypeSchema, requirementColumns } from "@/lib/validation/catalogs";
import { E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, V, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

// A new visit type of the client (visit_types_insert; docs/app.md, E1, U3, U4): code and zone are chosen once. A
// code the client already has gives 23505, shown on the code field.
export async function createVisitTypeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, NEW_VISIT_TYPE_FIELDS);
  const parsed = newVisitTypeSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual") {
    return failedForm(values, {}, E.forbidden);
  }
  const { code, label, zone } = parsed.data;
  const { error } = await supabase
    .from("visit_types")
    .insert({ client_id: actor.clientId, code, label, zone, ...requirementColumns(parsed.data) })
    .select("id");
  if (error !== null) {
    if (error.code === "23505") {
      return failedForm(values, { code: V.codeTaken });
    }
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  redirect(`${CLIENT_VISIT_TYPES_PATH}?done=created`);
}
