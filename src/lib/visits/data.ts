import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

// The reads of the /visits area, with the caller's JWT (docs/app.md, L9, Y4): RLS gives each actor its scope.

type Client = SupabaseClient<Database>;

export type SiteRow = { id: string; name: string; address: string; time_zone: string };
export type Option = { value: string; label: string };
export type OfficeType = Option & {
  requires_email: boolean;
  requires_phone: boolean;
  requires_company: boolean;
  requires_vehicle_plate: boolean;
};

export async function loadSite(supabase: Client, siteId: string): Promise<SiteRow | null> {
  const { data, error } = await supabase.from("sites").select("id, name, address, time_zone").eq("id", siteId).maybeSingle();
  if (error !== null) throw new Error(`site query failed: ${error.code}`);
  return data;
}

// The sites a client-admin chooses from (Y10), by name.
export async function loadSites(supabase: Client): Promise<Option[]> {
  const { data, error } = await supabase.from("sites").select("id, name").order("name").order("id");
  if (error !== null) throw new Error(`sites query failed: ${error.code}`);
  return data.map((site) => ({ value: site.id, label: site.name }));
}

// The hosts of a site (site_members.is_host), by display name.
export async function loadHosts(supabase: Client, siteId: string): Promise<Option[]> {
  const { data, error } = await supabase
    .from("site_members")
    .select("user_id, user:users!site_members_user_id_client_id_account_type_fkey(display_name)")
    .eq("site_id", siteId)
    .eq("is_host", true);
  if (error !== null) throw new Error(`hosts query failed: ${error.code}`);
  return data
    .map((member) => ({ value: member.user_id, label: member.user?.display_name ?? member.user_id }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
}

// The active office visit types of the client (Y10), by label.
export async function loadOfficeTypes(supabase: Client): Promise<OfficeType[]> {
  const { data, error } = await supabase
    .from("visit_types")
    .select("id, label, requires_email, requires_phone, requires_company, requires_vehicle_plate")
    .eq("zone", "office")
    .eq("is_active", true)
    .order("label")
    .order("id");
  if (error !== null) throw new Error(`visit types query failed: ${error.code}`);
  return data.map(({ id, label, ...flags }) => ({ value: id, label, ...flags }));
}

const VISIT_SELECT = `id, client_id, site_id, visit_type_id, host_user_id, purpose, start_date, expected_end_date,
  expected_start_time, expected_end_time, created_by, cancelled_at,
  site:sites!visits_site_id_client_id_fkey(name, address, time_zone),
  type:visit_types!visits_visit_type_id_client_id_fkey(label, zone, is_active, requires_email, requires_phone, requires_company, requires_vehicle_plate),
  host:users!visits_host_user_id_client_id_fkey(display_name),
  creator:users!visits_created_by_client_id_fkey(display_name),
  canceller:users!visits_cancelled_by_client_id_fkey(display_name)`;

const PARTICIPANT_SELECT = `id, status, company_name, vehicle_plate, created_at,
  visitor:visitors!visit_participants_visitor_id_client_id_fkey(first_name, last_name, visitor_contacts(email))`;

export type VisitParticipant = {
  id: string;
  status: string;
  companyName: string | null;
  vehiclePlate: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
};

// One visit with its participants, or null when RLS does not return it (X3: another host's visit is a 404).
export async function loadVisit(supabase: Client, visitId: string) {
  const { data, error } = await supabase.from("visits").select(VISIT_SELECT).eq("id", visitId).maybeSingle();
  if (error !== null) throw new Error(`visit query failed: ${error.code}`);
  if (data === null) return null;
  const participants = await loadParticipants(supabase, visitId);
  return { ...data, participants };
}

export type LoadedVisit = NonNullable<Awaited<ReturnType<typeof loadVisit>>>;

export async function loadParticipants(supabase: Client, visitId: string): Promise<VisitParticipant[]> {
  const { data, error } = await supabase
    .from("visit_participants")
    .select(PARTICIPANT_SELECT)
    .eq("visit_id", visitId)
    .order("created_at")
    .order("id");
  if (error !== null) throw new Error(`participants query failed: ${error.code}`);
  return data.map((p) => ({
    id: p.id,
    status: p.status,
    companyName: p.company_name,
    vehiclePlate: p.vehicle_plate,
    firstName: p.visitor?.first_name ?? null,
    lastName: p.visitor?.last_name ?? null,
    email: p.visitor?.visitor_contacts[0]?.email ?? null,
  }));
}

// The emails whose visitor has a stored phone (X5), through visitor_autofill, which the RPC limits to the groups of Y7.
export async function storedPhones(supabase: Client, emails: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (const email of emails) {
    const { data, error } = await supabase.rpc("visitor_autofill", { p_email: email });
    if (error === null && data.length > 0 && data[0].phone !== null && data[0].phone.trim() !== "") {
      found.add(email);
    }
  }
  return found;
}
