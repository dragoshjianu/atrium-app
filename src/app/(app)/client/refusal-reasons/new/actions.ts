"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { CLIENT_REFUSAL_REASONS_PATH } from "@/lib/auth/nav";
import { NEW_REASON_FIELDS, newReasonSchema } from "@/lib/validation/catalogs";
import { E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, V, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

// A new refusal reason of the client (host_refusal_reasons_insert; docs/app.md, E1, U3). A code the client already
// has gives 23505, shown on the code field.
export async function createReasonAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, NEW_REASON_FIELDS);
  const parsed = newReasonSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual") {
    return failedForm(values, {}, E.forbidden);
  }
  const { error } = await supabase
    .from("host_refusal_reasons")
    .insert({ client_id: actor.clientId, code: parsed.data.code, label: parsed.data.label })
    .select("id");
  if (error !== null) {
    if (error.code === "23505") {
      return failedForm(values, { code: V.codeTaken });
    }
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  redirect(`${CLIENT_REFUSAL_REASONS_PATH}?done=created`);
}
