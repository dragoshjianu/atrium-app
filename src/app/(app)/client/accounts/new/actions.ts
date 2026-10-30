"use server";

import { redirect } from "next/navigation";

import { inviteAndCreate } from "@/lib/accounts/invite";
import { canInvite } from "@/lib/auth/can-invite";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { NEW_ACCOUNT_FIELDS, newAccountSchema } from "@/lib/validation/accounts";
import { E } from "@/lib/validation/errors";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

// An individual account of the client (docs/app.md, E1, E2, E3, L5, M1): zod, the pre-check (the actor and the
// site read under RLS), the invitation, then create_individual_account with the client-admin's JWT.
export async function createAccountAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, NEW_ACCOUNT_FIELDS);
  const parsed = newAccountSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  const { displayName, email, isClientAdmin, siteId, isResponsible, isHost, isHse } = parsed.data;
  if (actor.kind !== "individual") {
    return failedForm(values, {}, E.forbidden);
  }
  const target = { clientId: actor.clientId, accountType: "individual", isClientAdmin, siteId, isResponsible } as const;
  if (!canInvite(actor, target)) {
    return failedForm(values, {}, E.forbidden);
  }
  if (siteId !== null) {
    const site = await supabase.from("sites").select("id").eq("id", siteId).maybeSingle();
    if (site.error !== null || site.data === null) {
      return failedForm(values, {}, E.notFound);
    }
  }
  const result = await inviteAndCreate(email, (userId) =>
    supabase.rpc("create_individual_account", {
      p_user_id: userId,
      p_client_id: actor.clientId,
      p_display_name: displayName,
      p_is_client_admin: isClientAdmin,
      ...(siteId === null ? {} : { p_site_id: siteId }),
      p_is_responsible: isResponsible,
      p_is_host: isHost,
      p_is_hse: isHse,
    }),
  );
  if (!result.ok) {
    return failedForm(values, {}, result.key);
  }
  redirect(`${CLIENT_ACCOUNTS_PATH}?done=invited`);
}
