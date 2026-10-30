"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { CLIENT_SETTINGS_PATH } from "@/lib/auth/nav";
import { E, settingsErrorKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/fields";
import { clientSettingsSchema, SETTINGS_FIELDS, settingsColumns } from "@/lib/validation/settings";
import { failedForm } from "@/lib/validation/translate";

// The Visitors settings of the client: one update of its row through the column grants and RLS
// (visitor_client_settings_update; docs/app.md, E1, U7). The CHECKs of unit 4 stay the enforcement (23514).
export async function updateClientSettingsAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, SETTINGS_FIELDS);
  const parsed = clientSettingsSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual") {
    return failedForm(values, {}, E.forbidden);
  }
  const { data, error } = await supabase
    .from("visitor_client_settings")
    .update(settingsColumns(parsed.data))
    .eq("client_id", actor.clientId)
    .select("client_id");
  if (error !== null) {
    return failedForm(values, {}, settingsErrorKey(error.code));
  }
  if (data.length === 0) {
    return failedForm(values, {}, E.notFound);
  }
  redirect(`${CLIENT_SETTINGS_PATH}?done=updated`);
}
