"use server";

import { notFound, redirect } from "next/navigation";

import { isSharedKind } from "@/lib/accounts/roles";
import { inviteSharedAccount } from "@/lib/accounts/shared-accounts";
import { getCurrent } from "@/lib/auth/current";
import { SITE_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { E } from "@/lib/validation/errors";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/fields";
import { SHARED_INVITE_FIELDS, sharedInviteSchema } from "@/lib/validation/sites";
import { failedForm } from "@/lib/validation/translate";

// The missing reception or security account of the site-responsible's own site (docs/app.md, E8, T3): the site
// and its shared accounts read under RLS first, so that no email leaves for a kind the site already has.
export async function inviteSiteSharedAction(kind: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, SHARED_INVITE_FIELDS);
  if (!isSharedKind(kind)) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = sharedInviteSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual" || actor.site === null) {
    notFound();
  }
  const siteId = actor.site.siteId;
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
  redirect(`${SITE_ACCOUNTS_PATH}?done=invited`);
}
