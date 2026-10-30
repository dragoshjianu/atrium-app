"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { CLIENT_ACCOUNTS_PATH } from "@/lib/auth/nav";
import {
  ACCOUNT_NAME_FIELDS,
  accountNameSchema,
  ASSIGN_SITE_FIELDS,
  assignSiteSchema,
  CLIENT_ADMIN_FIELDS,
  clientAdminSchema,
  SITE_ROLES_FIELDS,
  siteRolesSchema,
} from "@/lib/validation/accounts";
import { E, sqlstateKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, rowId, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

const DONE = `${CLIENT_ACCOUNTS_PATH}?done=updated`;

// One-row edits of an account through the column grants and RLS, with no RPC (docs/app.md, E2, L9). Each form
// is one statement, so N1 and N2, checked at commit, see exactly that change.

// The display name of an account (users_update).
export async function renameAccountAction(userId: string, _previous: FormState, formData: FormData): Promise<FormState> {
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

// The client-admin flag of another individual account (users_update). Q3: never one's own, also on the server.
// N1 (the last client-admin) and N2 (an account without a site) return 23514.
export async function setClientAdminAction(userId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, CLIENT_ADMIN_FIELDS);
  if (!rowId.safeParse(userId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = clientAdminSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  if (userId === actor.userId) {
    return failedForm(values, {}, E.forbidden);
  }
  const account = await supabase.from("users").select("account_type").eq("id", userId).maybeSingle();
  if (account.error !== null || account.data === null) {
    return failedForm(values, {}, E.notFound);
  }
  if (account.data.account_type !== "individual") {
    return failedForm(values, {}, E.invalid);
  }
  const { data, error } = await supabase
    .from("users")
    .update({ is_client_admin: parsed.data.isClientAdmin })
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

// The roles of an account on its site (site_members_update): at least one.
export async function updateRolesAction(userId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, SITE_ROLES_FIELDS);
  if (!rowId.safeParse(userId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = siteRolesSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase } = await getCurrent();
  const { isResponsible, isHost, isHse } = parsed.data;
  const { data, error } = await supabase
    .from("site_members")
    .update({ is_responsible: isResponsible, is_host: isHost, is_hse: isHse })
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

// A site with roles for an individual account that has none (site_members_insert, Q2): once. The account and
// the site are read under RLS first; a second site would be refused by the primary key (23505).
export async function assignSiteAction(userId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ASSIGN_SITE_FIELDS);
  if (!rowId.safeParse(userId).success) {
    return failedForm(values, {}, E.notFound);
  }
  const parsed = assignSiteSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual") {
    return failedForm(values, {}, E.forbidden);
  }
  const { siteId, isResponsible, isHost, isHse } = parsed.data;
  const [account, site] = await Promise.all([
    supabase.from("users").select("account_type").eq("id", userId).maybeSingle(),
    supabase.from("sites").select("id").eq("id", siteId).maybeSingle(),
  ]);
  if (account.error !== null || account.data === null || site.error !== null || site.data === null) {
    return failedForm(values, {}, E.notFound);
  }
  if (account.data.account_type !== "individual") {
    return failedForm(values, {}, E.invalid);
  }
  const { error } = await supabase.from("site_members").insert({
    user_id: userId,
    site_id: siteId,
    client_id: actor.clientId,
    is_responsible: isResponsible,
    is_host: isHost,
    is_hse: isHse,
  });
  if (error !== null) {
    return failedForm(values, {}, sqlstateKey(error.code));
  }
  redirect(DONE);
}
