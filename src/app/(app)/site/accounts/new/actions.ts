"use server";

import { redirect } from "next/navigation";

import { inviteAndCreate } from "@/lib/accounts/invite";
import { canInvite } from "@/lib/auth/can-invite";
import { getCurrent } from "@/lib/auth/current";
import { SITE_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { SITE_ACCOUNT_FIELDS, siteAccountSchema } from "@/lib/validation/accounts";
import { E } from "@/lib/validation/errors";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

// An individual account of the site-responsible's own site (docs/app.md, E2, E3, L5, M1, T4): zod, the pre-check
// (the actor and his site read under RLS), the invitation, then create_individual_account with his JWT.
export async function createSiteAccountAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, SITE_ACCOUNT_FIELDS);
  const parsed = siteAccountSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual" || actor.site === null) {
    return failedForm(values, {}, E.forbidden);
  }
  const siteId = actor.site.siteId;
  const target = { clientId: actor.clientId, accountType: "individual", isClientAdmin: false, siteId, isResponsible: false } as const;
  if (!canInvite(actor, target)) {
    return failedForm(values, {}, E.forbidden);
  }
  const site = await supabase.from("sites").select("id").eq("id", siteId).maybeSingle();
  if (site.error !== null || site.data === null) {
    return failedForm(values, {}, E.notFound);
  }
  const { displayName, email, isHost, isHse } = parsed.data;
  const result = await inviteAndCreate(email, (userId) =>
    supabase.rpc("create_individual_account", {
      p_user_id: userId,
      p_client_id: actor.clientId,
      p_display_name: displayName,
      p_is_client_admin: false,
      p_site_id: siteId,
      p_is_responsible: false,
      p_is_host: isHost,
      p_is_hse: isHse,
    }),
  );
  if (!result.ok) {
    return failedForm(values, {}, result.key);
  }
  redirect(`${SITE_ACCOUNTS_PATH}?done=invited`);
}
