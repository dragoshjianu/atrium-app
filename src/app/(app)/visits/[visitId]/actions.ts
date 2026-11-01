"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { VISITS_PATH } from "@/lib/auth/nav";
import { E, visitErrorKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, rowId, V, type FormState, type ValidationKey } from "@/lib/validation/fields";
import { siteToday, VISIT_FIELDS, visitSchema } from "@/lib/validation/visits";
import { accessOf, canChooseHost, canEditVisit } from "@/lib/visits/access";
import { loadHosts, loadOfficeTypes, loadVisit } from "@/lib/visits/data";
import { placeError, visitFailed } from "@/lib/visits/form-state";
import { expectedParticipants, sendVisitMail } from "@/lib/visits/mail";
import { cancelNotices, editNotices, participantCancelNotices } from "@/lib/visits/notices";

import { doneQuery } from "../done-alerts";

const fail = (key: (typeof E)[keyof typeof E]) => ({ field: null, key, missing: [] });

const scheduleOf = (v: { start: string; end: string; startTime: string | null; endTime: string | null }) => ({
  startDate: v.start,
  endDate: v.end,
  startTime: v.startTime,
  endTime: v.endTime,
});

// The edit of a visit (visits_update; docs/app.md, Y10, X1, X5, X6): the checks the server can make first; the start
// date only when it changes (Y9); a type that changes must be an active office type (Z6), while an unchanged one may
// have been deactivated since; then one update under RLS, and the emails of X9.
export async function updateVisitAction(visitId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, VISIT_FIELDS);
  if (!rowId.safeParse(visitId).success) {
    return visitFailed(values, {}, fail(E.notFound));
  }
  const { supabase, actor } = await getCurrent();
  const visit = await loadVisit(supabase, visitId);
  if (visit === null) {
    return visitFailed(values, {}, fail(E.notFound));
  }
  if (actor.kind !== "individual" || !canEditVisit(actor, accessOf(visit))) {
    return visitFailed(values, {}, fail(visit.cancelled_at !== null ? E.visitCancelled : E.forbidden));
  }
  const chooseHost = canChooseHost(actor, visit.site_id, visit.created_by);
  const parsed = visitSchema.safeParse({ ...values, hostUserId: chooseHost ? values.hostUserId : visit.host_user_id });
  if (!parsed.success) {
    return visitFailed(values, fieldErrors(parsed.error));
  }
  const next = parsed.data;
  const errors: Record<string, ValidationKey> = {};
  if (next.startDate !== visit.start_date && next.startDate < siteToday(visit.site?.time_zone ?? "UTC")) {
    errors.startDate = V.startPast;
  }
  if (next.visitTypeId !== visit.visit_type_id && !(await loadOfficeTypes(supabase)).some((t) => t.value === next.visitTypeId)) {
    errors.visitTypeId = V.typeInactive;
  }
  if (next.hostUserId !== visit.host_user_id && !(await loadHosts(supabase, visit.site_id)).some((h) => h.value === next.hostUserId)) {
    errors.hostUserId = V.hostNotOnSite;
  }
  if (Object.keys(errors).length > 0) {
    return visitFailed(values, errors);
  }

  const { data, error } = await supabase
    .from("visits")
    .update({
      host_user_id: next.hostUserId,
      visit_type_id: next.visitTypeId,
      purpose: next.purpose,
      start_date: next.startDate,
      expected_end_date: next.endDate,
      expected_start_time: next.startTime === "" ? null : next.startTime,
      expected_end_time: next.endTime === "" ? null : next.endTime,
    })
    .eq("id", visitId)
    .select("id");
  if (error !== null) {
    const placed = placeError(visitErrorKey(error.code, error.message), (field) => (field === "email" ? null : field));
    return visitFailed(values, placed.fieldKeys, placed.formError);
  }
  if (data.length === 0) {
    return visitFailed(values, {}, fail(E.forbidden));
  }
  const plan = editNotices(
    {
      hostUserId: visit.host_user_id,
      schedule: scheduleOf({
        start: visit.start_date,
        end: visit.expected_end_date,
        startTime: visit.expected_start_time,
        endTime: visit.expected_end_time,
      }),
    },
    {
      hostUserId: next.hostUserId,
      schedule: scheduleOf({
        start: next.startDate,
        end: next.endDate,
        startTime: next.startTime || null,
        endTime: next.endTime || null,
      }),
    },
    actor.userId,
  );
  const notSent = await sendVisitMail(supabase, visitId, plan, actor.displayName);
  redirect(`${VISITS_PATH}/${visitId}${doneQuery("updated", notSent)}`);
}

// The cancellation of a visit (docs/app.md, X7): final; the trigger sets cancelled_at and cancelled_by and turns the
// expected participants cancelled, so they are read before it for their emails (Y12).
export async function cancelVisitAction(visitId: string): Promise<FormState> {
  if (!rowId.safeParse(visitId).success) {
    return visitFailed({}, {}, fail(E.notFound));
  }
  const { supabase, actor } = await getCurrent();
  const visit = await loadVisit(supabase, visitId);
  if (visit === null) {
    return visitFailed({}, {}, fail(E.notFound));
  }
  if (actor.kind !== "individual" || !canEditVisit(actor, accessOf(visit))) {
    return visitFailed({}, {}, fail(visit.cancelled_at !== null ? E.visitCancelled : E.forbidden));
  }
  const before = await expectedParticipants(supabase, visitId);
  const { data, error } = await supabase
    .from("visits")
    .update({ cancelled_at: new Date().toISOString() })
    .eq("id", visitId)
    .is("cancelled_at", null)
    .select("id");
  if (error !== null) {
    return visitFailed({}, {}, { ...visitErrorKey(error.code, error.message), field: null });
  }
  if (data.length === 0) {
    return visitFailed({}, {}, fail(E.forbidden));
  }
  const notSent = await sendVisitMail(supabase, visitId, cancelNotices(visit.host_user_id, actor.userId), actor.displayName, {
    participants: before,
  });
  redirect(`${VISITS_PATH}/${visitId}${doneQuery("cancelled", notSent)}`);
}

// The cancellation of one expected participant (docs/app.md, X7, Y11): final, he cannot be added back.
export async function cancelParticipantAction(visitId: string, participantId: string): Promise<FormState> {
  if (!rowId.safeParse(visitId).success || !rowId.safeParse(participantId).success) {
    return visitFailed({}, {}, fail(E.notFound));
  }
  const { supabase, actor } = await getCurrent();
  const visit = await loadVisit(supabase, visitId);
  if (visit === null) {
    return visitFailed({}, {}, fail(E.notFound));
  }
  if (actor.kind !== "individual" || !canEditVisit(actor, accessOf(visit))) {
    return visitFailed({}, {}, fail(visit.cancelled_at !== null ? E.visitCancelled : E.forbidden));
  }
  const { data, error } = await supabase
    .from("visit_participants")
    .update({ status: "cancelled" })
    .eq("id", participantId)
    .eq("visit_id", visitId)
    .eq("status", "expected")
    .select("id");
  if (error !== null) {
    return visitFailed({}, {}, { ...visitErrorKey(error.code, error.message), field: null });
  }
  if (data.length === 0) {
    return visitFailed({}, {}, fail(E.participantFinal));
  }
  const notSent = await sendVisitMail(supabase, visitId, participantCancelNotices(), actor.displayName, {
    participantIds: [participantId],
  });
  redirect(`${VISITS_PATH}/${visitId}${doneQuery("participantCancelled", notSent)}`);
}
