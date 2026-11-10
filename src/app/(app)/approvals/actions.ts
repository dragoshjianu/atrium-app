"use server";

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { errorQuery } from "@/lib/arrivals/alerts";
import { loadSiteZone } from "@/lib/arrivals/data";
import { getCurrent } from "@/lib/auth/current";
import { APPROVALS_PATH, canApprove } from "@/lib/auth/nav";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { arrivalErrorKey, E, type ErrorKey } from "@/lib/validation/errors";
import { rowId, type FormState } from "@/lib/validation/fields";
import { siteToday } from "@/lib/validation/visits";

// The host of the caller's site, with its date of today (J12).
async function host() {
  const { supabase, actor } = await getCurrent();
  if (!canApprove(actor) || actor.kind !== "individual" || actor.site === null) return null;
  const site = await loadSiteZone(supabase, actor.site.siteId);
  if (site === null) return null;
  return { supabase, userId: actor.userId, today: siteToday(site.time_zone) };
}

function fail(key: ErrorKey): never {
  redirect(`${APPROVALS_PATH}${errorQuery(key)}`);
}

// J12, K8: Approve all waiting (n) of one visit of the host, without a dialog: the arrivals of today still within their
// wait, in one update, all or nothing. A wait that ended meanwhile fails the update (23514), and nothing is approved.
export async function approveAllAction(formData: FormData): Promise<void> {
  const visit = rowId.safeParse(formData.get("visit"));
  if (!visit.success) fail(E.invalid);
  const current = await host();
  if (current === null) fail(E.forbidden);
  const { supabase, today } = current;
  const { data: participants, error: readError } = await supabase
    .from("visit_participants")
    .select("id, visit_arrivals(id, arrival_date, status, wait_expires_at)")
    .eq("visit_id", visit.data);
  if (readError !== null) fail(arrivalErrorKey(readError.code, readError.message));
  const now = Date.now();
  const ids = participants
    .flatMap((p) => p.visit_arrivals)
    .filter((a) => a.arrival_date === today && a.status === "awaiting_host" && a.wait_expires_at !== null && Date.parse(a.wait_expires_at) > now)
    .map((a) => a.id);
  if (ids.length === 0) fail(E.waitEnded);
  const { data, error } = await supabase.from("visit_arrivals").update({ status: "approved" }).in("id", ids).select("id");
  if (error !== null) fail(arrivalErrorKey(error.code, error.message));
  if (data.length !== ids.length) fail(E.arrivalState);
  redirect(`${APPROVALS_PATH}?done=approved`);
}

// J12, K8, K11: the refusal of one participant, with an active reason of the client, in its dialog. The trigger sets
// refused_by and refused_at, the arrival to refused and the participant to refused for the whole visit. The generated
// Insert type requires refused_by, which the column grant refuses: the row is built without it and cast once.
export async function refuseAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const t = await getTranslations();
  const failed = (key: ErrorKey): FormState => ({ errors: {}, message: t(key), values: {} });
  const arrival = rowId.safeParse(formData.get("arrival"));
  const reason = rowId.safeParse(formData.get("reason"));
  if (!arrival.success) return failed(E.invalid);
  if (!reason.success) return { errors: { reason: t("validation.required") }, message: null, values: {} };
  const current = await host();
  if (current === null) return failed(E.forbidden);
  const { data: row, error: readError } = await current.supabase
    .from("visit_arrivals")
    .select("participant_id, client_id, site_id")
    .eq("id", arrival.data)
    .maybeSingle();
  if (readError !== null) return failed(arrivalErrorKey(readError.code, readError.message));
  if (row === null) return failed(E.notFound);
  const refusal: Omit<TablesInsert<"participant_refusals">, "refused_by" | "refused_at" | "created_at"> = {
    participant_id: row.participant_id,
    client_id: row.client_id,
    site_id: row.site_id,
    arrival_id: arrival.data,
    reason_id: reason.data,
  };
  const { error } = await current.supabase
    .from("participant_refusals")
    .insert(refusal as TablesInsert<"participant_refusals">);
  if (error !== null) return failed(arrivalErrorKey(error.code, error.message));
  redirect(`${APPROVALS_PATH}?done=refused`);
}
