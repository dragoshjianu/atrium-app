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
import { E, sqlstateKey, switchErrorKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/fields";
import { switchDone, switchSchema, type SwitchTarget } from "@/lib/validation/modules";
import { failedForm } from "@/lib/validation/translate";

const clientIdSchema = z.guid();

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

// A switch of a module or a feature of the client (docs/app.md, W8, W11; docs/schema/activation.md, W2, W3): the RPC
// with the platform admin's JWT, so that the audit log records him (W6), then the same page with `?done=` (W11).
async function switchAction(target: SwitchTarget, clientId: string, code: string, active: boolean): Promise<FormState> {
  const parsed = switchSchema.safeParse({ clientId, code, active });
  if (!parsed.success) {
    return failedForm({}, {}, E.invalid);
  }
  const { supabase } = await getCurrent();
  const args = { p_client_id: parsed.data.clientId, p_is_active: parsed.data.active };
  const { error } =
    target === "module"
      ? await supabase.rpc("set_client_module_active", { ...args, p_module_code: parsed.data.code })
      : await supabase.rpc("set_client_feature_active", { ...args, p_feature_code: parsed.data.code });
  if (error !== null) {
    return failedForm({}, {}, switchErrorKey(error.code));
  }
  redirect(`${PLATFORM_CLIENTS_PATH}/${parsed.data.clientId}?done=${switchDone(target, parsed.data.active)}`);
}

// An optional module on or off (set_client_module_active). The page binds the client, the module and the state.
export async function setModuleActiveAction(clientId: string, moduleCode: string, active: boolean): Promise<FormState> {
  return switchAction("module", clientId, moduleCode, active);
}

// A feature with toggle_level platform on or off (set_client_feature_active), bound in the same way.
export async function setFeatureActiveAction(clientId: string, featureCode: string, active: boolean): Promise<FormState> {
  return switchAction("feature", clientId, featureCode, active);
}
