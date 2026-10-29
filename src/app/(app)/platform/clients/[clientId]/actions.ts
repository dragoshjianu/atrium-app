"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { inviteAndCreate } from "@/lib/accounts/invite";
import { canInvite } from "@/lib/auth/can-invite";
import { getCurrent } from "@/lib/auth/current";
import { PLATFORM_CLIENTS_PATH } from "@/lib/auth/nav";
import {
  INVITE_CLIENT_ADMIN_FIELDS,
  inviteClientAdminSchema,
  RENAME_CLIENT_FIELDS,
  renameClientSchema,
} from "@/lib/validation/clients";
import { E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

const clientIdSchema = z.uuid();

// The rename of a client: one-row edit through the column grant and RLS (docs/app.md, E2, L9).
export async function renameClientAction(
  clientId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, RENAME_CLIENT_FIELDS);
  if (!clientIdSchema.safeParse(clientId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = renameClientSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase
    .from("clients")
    .update({ name: parsed.data.name })
    .eq("id", clientId)
    .select("id");
  if (error !== null) {
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  if (data.length === 0) {
    return failedForm(values, {}, E.notFound);
  }
  redirect(`${PLATFORM_CLIENTS_PATH}?done=renamed`);
}

// One more client-admin of an existing client (E1, E3, L5, M1): zod, the pre-check (the actor and the
// client read under RLS), the invitation, then create_individual_account with the caller's JWT.
export async function inviteClientAdminAction(
  clientId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, INVITE_CLIENT_ADMIN_FIELDS);
  if (!clientIdSchema.safeParse(clientId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = inviteClientAdminSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  const target = { clientId, accountType: "individual", isClientAdmin: true, siteId: null, isResponsible: false } as const;
  if (!canInvite(actor, target)) {
    return failedForm(values, {}, E.forbidden);
  }
  const client = await supabase.from("clients").select("id").eq("id", clientId).maybeSingle();
  if (client.error !== null || client.data === null) {
    return failedForm(values, {}, E.notFound);
  }
  const { displayName, email } = parsed.data;
  const result = await inviteAndCreate(email, (userId) =>
    supabase.rpc("create_individual_account", {
      p_user_id: userId,
      p_client_id: clientId,
      p_display_name: displayName,
      p_is_client_admin: true,
    }),
  );
  if (!result.ok) {
    return failedForm(values, {}, result.key);
  }
  redirect(`${PLATFORM_CLIENTS_PATH}?done=invited`);
}
