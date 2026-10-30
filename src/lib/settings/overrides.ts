// The Visitors settings of a client and the overrides of a site (docs/app.md, U8, U9; docs/schema/core.md, Module
// settings). Pure, so that Vitest covers them; the database stays the enforcement.

// The six settings as the columns of visitor_client_settings.
export type ClientSettings = {
  auto_checkout_time: string;
  working_hours_start: string;
  working_hours_end: string;
  host_wait_minutes: number;
  number_retention_months: number;
  retention_months: number;
};

// The same columns on visitor_site_settings, where null means no override.
export type SiteOverrides = { [K in keyof ClientSettings]: ClientSettings[K] | null };

export const SETTING_COLUMNS = [
  "auto_checkout_time",
  "working_hours_start",
  "working_hours_end",
  "host_wait_minutes",
  "number_retention_months",
  "retention_months",
] as const satisfies readonly (keyof ClientSettings)[];

export const RETENTIONS = ["number_retention_months", "retention_months"] as const;
export type Retention = (typeof RETENTIONS)[number];

// A retention override above the current client value has no effect, since the effective value is LEAST of the
// two; the interface flags it (U9).
export function ineffectiveRetentions(client: ClientSettings, site: SiteOverrides | null): Retention[] {
  if (site === null) return [];
  return RETENTIONS.filter((key) => {
    const value = site[key];
    return value !== null && value > client[key];
  });
}

// The pre-check of the shorten-only trigger (U8): a retention above the client value is refused on insert when it
// is set, and on update only when it changes, so an override a later client change made ineffective does not
// block other edits.
export function retentionsAboveClient(
  client: ClientSettings,
  existing: SiteOverrides | null,
  next: SiteOverrides,
): Retention[] {
  return RETENTIONS.filter((key) => {
    const value = next[key];
    if (value === null || value <= client[key]) return false;
    return existing === null || existing[key] !== value;
  });
}

// How a save writes the site row (U8): a row exists only while it holds an override (the CHECK of unit 4), so
// clearing every field deletes it, and nothing is written for a site without a row and without an override.
export type SaveKind = "insert" | "update" | "delete" | "none";

export function saveKind(existing: SiteOverrides | null, next: SiteOverrides): SaveKind {
  const empty = SETTING_COLUMNS.every((key) => next[key] === null);
  if (existing === null) return empty ? "none" : "insert";
  return empty ? "delete" : "update";
}

// A time of the database ("22:00:00") as the form shows it ("22:00").
export function formTime(value: string | null): string {
  return value === null ? "" : value.slice(0, 5);
}
