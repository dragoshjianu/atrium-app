import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { E, settingsErrorKey, type ErrorKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, V, type ValidationKey } from "@/lib/validation/fields";
import { FIELD_OF, SETTINGS_FIELDS, settingsColumns, siteOverridesSchema } from "@/lib/validation/settings";

import { retentionsAboveClient, saveKind, SETTING_COLUMNS, type ClientSettings, type SiteOverrides } from "./overrides";

type Supabase = SupabaseClient<Database>;

const COLUMNS = SETTING_COLUMNS.join(", ");

export type SiteSettings = {
  site: { id: string; name: string; clientId: string };
  client: ClientSettings;
  overrides: SiteOverrides | null;
  effective: ClientSettings;
};

// The settings of a site with the caller's JWT (docs/app.md, U8): its row, the client row, and the effective values
// through visitor_site_effective_settings, which server code uses for them (docs/schema/core.md, Module settings).
// null when RLS shows the caller no such site.
export async function loadSiteSettings(supabase: Supabase, siteId: string): Promise<SiteSettings | null> {
  const [site, overrides, effective] = await Promise.all([
    supabase.from("sites").select("id, name, client_id").eq("id", siteId).maybeSingle(),
    supabase.from("visitor_site_settings").select(COLUMNS).eq("site_id", siteId).maybeSingle<SiteOverrides>(),
    supabase.rpc("visitor_site_effective_settings", { p_site_id: siteId }),
  ]);
  if (site.error !== null || overrides.error !== null || effective.error !== null) {
    throw new Error(`site settings query failed: ${site.error?.code ?? overrides.error?.code ?? effective.error?.code}`);
  }
  if (site.data === null || effective.data.length !== 1) {
    return null;
  }
  const client = await supabase
    .from("visitor_client_settings")
    .select(COLUMNS)
    .eq("client_id", site.data.client_id)
    .maybeSingle<ClientSettings>();
  if (client.error !== null) {
    throw new Error(`client settings query failed: ${client.error.code}`);
  }
  if (client.data === null) {
    return null;
  }
  const row = effective.data[0];
  return {
    site: { id: site.data.id, name: site.data.name, clientId: site.data.client_id },
    client: client.data,
    overrides: overrides.data,
    effective: {
      auto_checkout_time: row.auto_checkout_time,
      working_hours_start: row.working_hours_start,
      working_hours_end: row.working_hours_end,
      host_wait_minutes: row.host_wait_minutes,
      number_retention_months: row.number_retention_months,
      retention_months: row.retention_months,
    },
  };
}

export type SaveResult =
  | { ok: true; done: "updated" | "cleared" }
  | { ok: false; values: Record<string, string>; fieldKeys: Record<string, ValidationKey>; key: ErrorKey | null };

// Saves the overrides of a site (U8): zod; the site, its row and the client row read again with the caller's JWT;
// the pre-check of the shorten-only trigger; then a delete when every field is empty, or an update of the existing
// row, or an insert. No upsert: its DO UPDATE would write site_id and client_id, which have no update grant. RLS and
// the trigger of unit 4 stay the enforcement.
export async function saveSiteOverrides(supabase: Supabase, siteId: string, formData: FormData): Promise<SaveResult> {
  const values = formValues(formData, SETTINGS_FIELDS);
  const fail = (fieldKeys: Record<string, ValidationKey>, key: ErrorKey | null = null): SaveResult => ({
    ok: false,
    values,
    fieldKeys,
    key,
  });
  const parsed = siteOverridesSchema.safeParse(values);
  if (!parsed.success) {
    return fail(fieldErrors(parsed.error));
  }
  const settings = await loadSiteSettings(supabase, siteId);
  if (settings === null) {
    return fail({}, E.notFound);
  }
  const next = settingsColumns(parsed.data);
  const above = retentionsAboveClient(settings.client, settings.overrides, next);
  if (above.length > 0) {
    return fail(Object.fromEntries(above.map((key) => [FIELD_OF[key], V.retentionAboveClient])));
  }
  const kind = saveKind(settings.overrides, next);
  if (kind === "none") {
    return { ok: true, done: "cleared" };
  }
  const table = supabase.from("visitor_site_settings");
  const result =
    kind === "delete"
      ? await table.delete().eq("site_id", siteId).select("site_id")
      : kind === "update"
        ? await table.update(next).eq("site_id", siteId).select("site_id")
        : await table.insert({ site_id: siteId, client_id: settings.site.clientId, ...next }).select("site_id");
  if (result.error !== null) {
    return fail({}, settingsErrorKey(result.error.code));
  }
  if (result.data.length === 0) {
    return fail({}, E.notFound);
  }
  return { ok: true, done: kind === "delete" ? "cleared" : "updated" };
}
