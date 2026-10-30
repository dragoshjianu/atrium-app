"use server";

import { redirect } from "next/navigation";

import { inviteSharedAccount } from "@/lib/accounts/shared-accounts";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_SITES_PATH } from "@/lib/auth/nav";
import { E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/fields";
import { NEW_SITE_FIELDS, newSiteSchema } from "@/lib/validation/sites";
import { failedForm } from "@/lib/validation/translate";

// A new site of the client with its two shared accounts (docs/app.md, E1, E8): zod, the site with the
// client-admin's JWT, then the reception and the security invitation. If one fails, the site stays and the
// list shows it as incomplete, with a new invitation on its page.
export async function createSiteAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, NEW_SITE_FIELDS);
  const parsed = newSiteSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual" || !actor.isClientAdmin) {
    return failedForm(values, {}, E.forbidden);
  }
  const { name, address, timeZone, receptionEmail, securityEmail } = parsed.data;
  const { data: site, error } = await supabase
    .from("sites")
    .insert({ client_id: actor.clientId, name, address, time_zone: timeZone })
    .select("id, name")
    .single();
  if (error !== null) {
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  const reception = await inviteSharedAccount(supabase, actor, site, "reception", receptionEmail);
  const security = await inviteSharedAccount(supabase, actor, site, "security", securityEmail);
  redirect(`${CLIENT_SITES_PATH}?done=${reception.ok && security.ok ? "created" : "createdIncomplete"}`);
}
