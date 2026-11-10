import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

// The reads of the board, the approvals and the privacy notice, with the caller's JWT (docs/app.md, J8, J12, L9): RLS
// gives each actor its scope (reception the visits of today and tomorrow of its site, a site-responsible every visit
// of his site, a host his own visits).

type Client = SupabaseClient<Database>;

export type Notice = { version: number; body: string };

// The current version of the client's privacy notice, or null when the client has none (J1, J4).
export async function loadCurrentNotice(supabase: Client): Promise<Notice | null> {
  const { data, error } = await supabase
    .from("visitor_privacy_notices")
    .select("version, body")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error !== null) throw new Error(`notice query failed: ${error.code}`);
  return data;
}

export async function loadSiteZone(supabase: Client, siteId: string): Promise<{ name: string; time_zone: string } | null> {
  const { data, error } = await supabase.from("sites").select("name, time_zone").eq("id", siteId).maybeSingle();
  if (error !== null) throw new Error(`site query failed: ${error.code}`);
  return data;
}

const DAY_SELECT = `id, start_date, expected_end_date, expected_start_time, expected_end_time, host_user_id,
  host:users!visits_host_user_id_client_id_fkey(display_name),
  type:visit_types!visits_visit_type_id_client_id_fkey(label, zone, requires_identity_document),
  visit_participants(id, status, company_name, vehicle_plate, created_at,
    visitor:visitors!visit_participants_visitor_id_client_id_fkey(first_name, last_name, gdpr_consent_version),
    visit_arrivals(id, arrival_date, status, wait_expires_at, checked_in_at))`;

export type DayArrival = { id: string; status: string; waitExpiresAt: string | null; checkedInAt: string | null };

export type DayParticipant = {
  id: string;
  status: string;
  name: string;
  company: string | null;
  plate: string | null;
  consentVersion: number | null;
  arrival: DayArrival | null;
};

export type DayVisit = {
  id: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  hostUserId: string;
  host: string;
  type: string;
  needsDocument: boolean;
  participants: DayParticipant[];
};

// The office visits of a day at a site, not cancelled, with their participants and the arrival of that day (J8);
// gate visits come in step 6d. A host reads only his own visits (J12).
export async function loadDay(supabase: Client, siteId: string, day: string, hostUserId?: string): Promise<DayVisit[]> {
  let query = supabase
    .from("visits")
    .select(DAY_SELECT)
    .eq("site_id", siteId)
    .lte("start_date", day)
    .gte("expected_end_date", day)
    .is("cancelled_at", null);
  if (hostUserId !== undefined) query = query.eq("host_user_id", hostUserId);
  const { data, error } = await query;
  if (error !== null) throw new Error(`day query failed: ${error.code}`);
  return data
    .filter((v) => v.type?.zone === "office")
    .map((v) => ({
      id: v.id,
      startDate: v.start_date,
      endDate: v.expected_end_date,
      startTime: v.expected_start_time,
      endTime: v.expected_end_time,
      hostUserId: v.host_user_id,
      host: v.host?.display_name ?? "",
      type: v.type?.label ?? "",
      needsDocument: v.type?.requires_identity_document ?? false,
      participants: [...v.visit_participants]
        .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
        .map((p) => {
          const arrival = p.visit_arrivals.find((a) => a.arrival_date === day) ?? null;
          return {
            id: p.id,
            status: p.status,
            name: [p.visitor?.first_name, p.visitor?.last_name].filter(Boolean).join(" "),
            company: p.company_name,
            plate: p.vehicle_plate,
            consentVersion: p.visitor?.gdpr_consent_version ?? null,
            arrival:
              arrival === null
                ? null
                : {
                    id: arrival.id,
                    status: arrival.status,
                    waitExpiresAt: arrival.wait_expires_at,
                    checkedInAt: arrival.checked_in_at,
                  },
          };
        }),
    }));
}

export type EarlierArrival = {
  id: string;
  arrivalDate: string;
  checkedInAt: string | null;
  name: string;
  company: string | null;
  type: string;
  host: string;
};

// Arrivals still checked in from an earlier day (K6), until the automatic check-out of unit 7: reception reads those
// of the visits still running, a site-responsible all those of his site.
export async function loadEarlierCheckIns(supabase: Client, siteId: string, today: string): Promise<EarlierArrival[]> {
  const { data, error } = await supabase
    .from("visit_arrivals")
    .select(
      `id, arrival_date, checked_in_at,
       participant:visit_participants!visit_arrivals_participant_id_site_id_client_id_fkey(company_name,
         visitor:visitors!visit_participants_visitor_id_client_id_fkey(first_name, last_name),
         visit:visits!visit_participants_visit_id_site_id_client_id_fkey(
           type:visit_types!visits_visit_type_id_client_id_fkey(label),
           host:users!visits_host_user_id_client_id_fkey(display_name)))`,
    )
    .eq("site_id", siteId)
    .eq("status", "checked_in")
    .lt("arrival_date", today)
    .order("arrival_date")
    .order("id");
  if (error !== null) throw new Error(`earlier arrivals query failed: ${error.code}`);
  return data.map((a) => ({
    id: a.id,
    arrivalDate: a.arrival_date,
    checkedInAt: a.checked_in_at,
    name: [a.participant?.visitor?.first_name, a.participant?.visitor?.last_name].filter(Boolean).join(" "),
    company: a.participant?.company_name ?? null,
    type: a.participant?.visit?.type?.label ?? "",
    host: a.participant?.visit?.host?.display_name ?? "",
  }));
}
