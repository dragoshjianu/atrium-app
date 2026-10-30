"use server";

import { redirect } from "next/navigation";

import { isSharedKind } from "@/lib/accounts/roles";
import { inviteSharedAccount } from "@/lib/accounts/shared-accounts";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_SITES_PATH } from "@/lib/auth/nav";
import { E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, rowId, type FormState } from "@/lib/validation/fields";
import { SHARED_INVITE_FIELDS, SITE_FIELDS, sharedInviteSchema, siteSchema } from "@/lib/validation/sites";
import { failedForm } from "@/lib/validation/translate";

// The fields of a site: one-row edit through the column grants and RLS (docs/app.md, E1, L9).
export async function updateSiteAction(siteId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, SITE_FIELDS);
  if (!rowId.safeParse(siteId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = siteSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase } = await getCurrent();
  const { name, address, timeZone } = parsed.data;
  const { data, error } = await supabase
    .from("sites")
    .update({ name, address, time_zone: timeZone })
    .eq("id", siteId)
    .select("id");
  if (error !== null) {
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  if (data.length === 0) {
    return failedForm(values, {}, E.notFound);
  }
  redirect(`${CLIENT_SITES_PATH}?done=updated`);
}

// The missing reception or security account of an incomplete site (E8): the site and its shared accounts read
// under RLS first, so that no email leaves for a kind the site already has.
export async function inviteSharedAction(
  siteId: string,
  kind: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, SHARED_INVITE_FIELDS);
  if (!rowId.safeParse(siteId).success || !isSharedKind(kind)) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = sharedInviteSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  const [site, shared] = await Promise.all([
    supabase.from("sites").select("id, name").eq("id", siteId).maybeSingle(),
    supabase.from("site_shared_accounts").select("kind").eq("site_id", siteId).eq("kind", kind),
  ]);
  if (site.error !== null || site.data === null || shared.error !== null) {
    return failedForm(values, {}, E.notFound);
  }
  if (shared.data.length > 0) {
    return failedForm(values, {}, E.duplicate);
  }
  const result = await inviteSharedAccount(supabase, actor, site.data, kind, parsed.data.email);
  if (!result.ok) {
    return failedForm(values, {}, result.key);
  }
  redirect(`${CLIENT_SITES_PATH}?done=invited`);
}
