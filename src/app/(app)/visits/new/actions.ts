"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { VISITS_PATH } from "@/lib/auth/nav";
import { E, visitErrorKey } from "@/lib/validation/errors";
import { fieldErrors, formValues, rowId, V, type FormState, type ValidationKey } from "@/lib/validation/fields";
import {
  missingRequirements,
  parseParticipants,
  participantValues,
  phoneLookups,
  rpcParticipant,
  siteToday,
  VISIT_FIELDS,
  visitSchema,
} from "@/lib/validation/visits";
import { canChooseHost, siteChoice } from "@/lib/visits/access";
import { loadHosts, loadOfficeTypes, loadSite, storedPhones } from "@/lib/visits/data";
import { placeError, visitFailed } from "@/lib/visits/form-state";
import { sendVisitMail } from "@/lib/visits/mail";
import { createNotices } from "@/lib/visits/notices";

import { doneQuery } from "../done-alerts";

const fail = (key: (typeof E)[keyof typeof E]) => ({ field: null, key, missing: [] });

// A new visit and its participants through create_visit (docs/app.md, Y5, Y10, X5, X6): zod and the checks the
// server can make first, so that each error lands on its row and field; then the RPC, whose errors are mapped as a
// backstop; then the emails (Y12, X9, X10), and the list with its alert (X8).
export async function createVisitAction(siteId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const visitValues = formValues(formData, VISIT_FIELDS);
  const rowsSent = participantValues(formData);
  const values = { ...visitValues, ...rowsSent.values };
  if (!rowId.safeParse(siteId).success) {
    return visitFailed(values, {}, fail(E.notFound));
  }
  const { supabase, actor } = await getCurrent();
  const choice = siteChoice(actor);
  if (actor.kind !== "individual" || choice === null || (choice !== "choose" && choice !== siteId)) {
    return visitFailed(values, {}, fail(E.forbidden));
  }
  const chooseHost = canChooseHost(actor, siteId, null);
  const parsed = visitSchema.safeParse({ ...visitValues, hostUserId: chooseHost ? visitValues.hostUserId : actor.userId });
  const rows = parseParticipants(rowsSent.values, rowsSent.count);
  const errors: Record<string, ValidationKey> = {
    ...(parsed.success ? {} : fieldErrors(parsed.error)),
    ...(rows.ok ? {} : rows.errors),
  };
  if (!parsed.success || !rows.ok) {
    return visitFailed(values, errors, !rows.ok && rows.countError ? fail(E.participantsCount) : null);
  }
  const visit = parsed.data;

  const site = await loadSite(supabase, siteId);
  if (site === null) {
    return visitFailed(values, {}, fail(E.notFound));
  }
  if (visit.startDate < siteToday(site.time_zone)) errors.startDate = V.startPast;
  const type = (await loadOfficeTypes(supabase)).find((option) => option.value === visit.visitTypeId);
  if (type === undefined) errors.visitTypeId = V.typeInactive;
  if (chooseHost && !(await loadHosts(supabase, siteId)).some((host) => host.value === visit.hostUserId)) {
    errors.hostUserId = V.hostNotOnSite;
  }
  if (type !== undefined) {
    Object.assign(errors, missingRequirements(rows.rows, type, await storedPhones(supabase, phoneLookups(rows.rows, type))));
  }
  if (Object.keys(errors).length > 0) {
    return visitFailed(values, errors);
  }

  const { data: visitId, error } = await supabase.rpc("create_visit", {
    p_site_id: siteId,
    p_visit_type_id: visit.visitTypeId,
    p_host_user_id: visit.hostUserId,
    p_purpose: visit.purpose,
    p_start_date: visit.startDate,
    p_expected_end_date: visit.endDate,
    p_participants: rows.rows.map(rpcParticipant),
    p_expected_start_time: visit.startTime === "" ? undefined : visit.startTime,
    p_expected_end_time: visit.endTime === "" ? undefined : visit.endTime,
  });
  if (error !== null) {
    // the form has no single email field: the same visitor twice goes to the form message
    const placed = placeError(visitErrorKey(error.code, error.message), (field) => (field === "email" ? null : field));
    return visitFailed(values, placed.fieldKeys, placed.formError);
  }
  const notSent = await sendVisitMail(supabase, visitId, createNotices(visit.hostUserId, actor.userId), actor.displayName);
  redirect(`${VISITS_PATH}${doneQuery("created", notSent)}`);
}
