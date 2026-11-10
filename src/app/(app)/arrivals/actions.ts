"use server";

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { errorQuery } from "@/lib/arrivals/alerts";
import { siteTime } from "@/lib/arrivals/board";
import { loadSiteZone } from "@/lib/arrivals/data";
import { sendArrivalMail } from "@/lib/arrivals/mail";
import { getCurrent } from "@/lib/auth/current";
import { ARRIVALS_PATH, canUseArrivals } from "@/lib/auth/nav";
import { arrivalErrorKey, E, type ErrorKey } from "@/lib/validation/errors";
import { rowId, type FormState } from "@/lib/validation/fields";
import { siteToday } from "@/lib/validation/visits";

const KINDS = ["notify", "checkIn", "checkOut", "sendAway", "checkOutEarlier"] as const;
type Kind = (typeof KINDS)[number];

const ids = z.array(rowId).min(1).max(20);

// The desk of the caller: reception or a site-responsible of the site (J8), with the site and its date of today.
async function desk() {
  const { supabase, actor } = await getCurrent();
  if (!canUseArrivals(actor)) return null;
  const siteId = actor.kind === "shared" ? actor.siteId : actor.kind === "individual" ? actor.site?.siteId : undefined;
  if (siteId === undefined) return null;
  const site = await loadSiteZone(supabase, siteId);
  if (site === null) return null;
  return { supabase, siteId, timeZone: site.time_zone, today: siteToday(site.time_zone) };
}

function fail(key: ErrorKey): never {
  redirect(`${ARRIVALS_PATH}${errorQuery(key)}`);
}

// J6, K5: the acceptance of the version of the notice shown in the dialog; a newer version is refused (23514) and the
// dialog says so.
export async function acceptNoticeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const t = await getTranslations();
  const failed = (key: ErrorKey): FormState => ({ errors: {}, message: t(key), values: {} });
  const participant = rowId.safeParse(formData.get("participant"));
  const version = z.coerce.number().int().positive().safeParse(formData.get("version"));
  if (!participant.success || !version.success) return failed(E.invalid);
  const current = await desk();
  if (current === null) return failed(E.forbidden);
  const { error } = await current.supabase.rpc("accept_privacy_notice", {
    p_participant_id: participant.data,
    p_version: version.data,
  });
  if (error !== null) return failed(arrivalErrorKey(error.code, error.message));
  redirect(`${ARRIVALS_PATH}?done=accepted`);
}

// The actions of the board on chosen participants of one visit (J7, J10, J11, K3, K7): all or nothing. Notify takes
// participant ids (notify_host starts, sends or renews the arrivals of today); check-in and check-out take the
// participants whose arrival of today is approved or checked in; Send away one arrival past its wait (J10); a check-out
// of an earlier day one arrival (K6).
export async function boardAction(formData: FormData): Promise<void> {
  const kind = KINDS.find((k) => k === formData.get("kind")) as Kind | undefined;
  const parsed = ids.safeParse(formData.getAll("id"));
  if (kind === undefined || !parsed.success || new Set(parsed.data).size !== parsed.data.length) fail(E.invalid);
  const chosen = parsed.data;
  const current = await desk();
  if (current === null) fail(E.forbidden);
  const { supabase, today } = current;

  if (kind === "notify") {
    const { data: rows, error } = await supabase.rpc("notify_host", { p_participant_ids: chosen });
    if (error !== null) fail(arrivalErrorKey(error.code, error.message));
    const { data: participant } = await supabase.from("visit_participants").select("visit_id").eq("id", chosen[0]).maybeSingle();
    const until = rows.map((r) => r.wait_expires_at).sort().at(-1) ?? new Date().toISOString();
    const sent = participant !== null && (await sendArrivalMail(supabase, participant.visit_id, rows.length, until));
    redirect(`${ARRIVALS_PATH}?done=notified&until=${siteTime(until, current.timeZone)}${sent ? "" : "&mail=failed"}`);
  }

  if (kind === "sendAway" || kind === "checkOutEarlier") {
    if (chosen.length !== 1) fail(E.invalid);
    const { data, error } = await supabase
      .from("visit_arrivals")
      .update(kind === "sendAway" ? { status: "expired" } : { status: "checked_out", checkout_method: "staff" })
      .eq("id", chosen[0])
      .eq("status", kind === "sendAway" ? "awaiting_host" : "checked_in")
      .select("id");
    if (error !== null) fail(arrivalErrorKey(error.code, error.message));
    if (data.length !== 1) fail(E.arrivalState);
    redirect(`${ARRIVALS_PATH}?done=${kind === "sendAway" ? "sentAway" : "checkedOut"}`);
  }

  // checkIn, checkOut: the arrivals of today of the chosen participants, all in the expected state, then one update.
  const from = kind === "checkIn" ? "approved" : "checked_in";
  const { data: arrivals, error: readError } = await supabase
    .from("visit_arrivals")
    .select("id, status")
    .in("participant_id", chosen)
    .eq("arrival_date", today);
  if (readError !== null) fail(arrivalErrorKey(readError.code, readError.message));
  if (arrivals.length !== chosen.length || arrivals.some((a) => a.status !== from)) fail(E.arrivalState);
  const { data, error } = await supabase
    .from("visit_arrivals")
    .update(kind === "checkIn" ? { status: "checked_in" } : { status: "checked_out", checkout_method: "staff" })
    .in(
      "id",
      arrivals.map((a) => a.id),
    )
    .select("id");
  if (error !== null) fail(arrivalErrorKey(error.code, error.message));
  if (data.length !== chosen.length) fail(E.arrivalState);
  redirect(`${ARRIVALS_PATH}?done=${kind === "checkIn" ? "checkedIn" : "checkedOut"}`);
}
