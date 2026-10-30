"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { SITE_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { ACCOUNT_NAME_FIELDS, accountNameSchema, MEMBER_ROLES_FIELDS, memberRolesSchema } from "@/lib/validation/accounts";
import { E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, rowId, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

const DONE = `${SITE_ACCOUNTS_PATH}?done=updated`;

// One-row edits of an account of the site-responsible's own site through the column grants and RLS, with no RPC
// (docs/app.md, E2, L9, T5). RLS applies N3: an account he may not edit gives zero rows, the not-found message.

// The display name of an account (users_update).
export async function renameSiteAccountAction(userId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ACCOUNT_NAME_FIELDS);
  if (!rowId.safeParse(userId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = accountNameSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase
    .from("users")
    .update({ display_name: parsed.data.displayName })
    .eq("id", userId)
    .select("id");
  if (error !== null) {
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  if (data.length === 0) {
    return failedForm(values, {}, E.notFound);
  }
  redirect(DONE);
}

// Host and HSE of an account of the site (site_members_update): at least one; is_responsible is never written.
export async function updateMemberRolesAction(userId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, MEMBER_ROLES_FIELDS);
  if (!rowId.safeParse(userId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = memberRolesSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase
    .from("site_members")
    .update({ is_host: parsed.data.isHost, is_hse: parsed.data.isHse })
    .eq("user_id", userId)
    .select("user_id");
  if (error !== null) {
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  if (data.length === 0) {
    return failedForm(values, {}, E.notFound);
  }
  redirect(DONE);
}
