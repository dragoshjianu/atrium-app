// The state of a module or a feature of a client, as "Modules and features" shows it on
// /platform/clients/[clientId] (docs/app.md, W8 to W11). Pure, so that Vitest covers it.

// A row of client_module_states (unit 9, W4). The generated types mark every column as not null, but a module with no
// row has no times, and an active one has no deadline.
export type ModuleStateRow = {
  module_code: string;
  label: string;
  is_mandatory: boolean;
  is_active: boolean;
  activated_at: string | null;
  deactivated_at: string | null;
  purged_at: string | null;
  purge_deadline: string | null;
};

// A client-level row of feature_activations, if the feature has one.
export type FeatureActivationRow = {
  feature_code: string;
  is_active: boolean;
  activated_at: string | null;
  deactivated_at: string | null;
};

// What the state column shows (W10): a mandatory module is always active and has no switch; an active one shows
// since when; an inactive one since when and, for a module whose data waits for the purge, the deadline; a module or
// a feature never activated has no row and no time.
export type SwitchState =
  | { kind: "always" }
  | { kind: "active"; since: string }
  | { kind: "inactive"; since: string; deadline: string | null }
  | { kind: "never" };

// A timestamp in UTC, `YYYY-MM-DD HH:MM UTC` (W10: a client has no time zone, its sites have). The seconds are cut,
// not rounded, so a deadline computed from a time keeps its minute. A value that is not a timestamp is a bug.
export function formatUtc(value: string): string {
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) {
    throw new Error(`not a timestamp: ${value}`);
  }
  const iso = time.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

// The state of a module from its row of client_module_states. The deadline comes from the database
// (module_purge_deadline, W4), never from a constant in the app; a purged module has no deadline left.
export function moduleState(row: ModuleStateRow): SwitchState {
  if (row.is_mandatory) {
    return { kind: "always" };
  }
  if (row.is_active) {
    return { kind: "active", since: formatUtc(row.activated_at ?? "") };
  }
  if (row.deactivated_at === null) {
    return { kind: "never" };
  }
  const deadline = row.purged_at === null && row.purge_deadline !== null ? formatUtc(row.purge_deadline) : null;
  return { kind: "inactive", since: formatUtc(row.deactivated_at), deadline };
}

// The state of a feature from its client-level row, if any. Switching a feature off stops only its behavior; its
// data follows its module (docs/schema/activation.md), so a feature has no deadline of its own.
export function featureState(row: FeatureActivationRow | undefined): SwitchState {
  if (row === undefined) {
    return { kind: "never" };
  }
  if (row.is_active) {
    return { kind: "active", since: formatUtc(row.activated_at ?? "") };
  }
  return { kind: "inactive", since: formatUtc(row.deactivated_at ?? ""), deadline: null };
}
