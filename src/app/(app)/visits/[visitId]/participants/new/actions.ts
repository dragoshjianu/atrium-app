"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { VISITS_PATH } from "@/lib/auth/nav";
import { E, visitErrorKey } from "@/lib/validation/errors";
import { rowId, type FormState } from "@/lib/validation/fields";
import {
  missingRequirements,
  parseParticipants,
  participantField,
  participantValues,
  phoneLookups,
  rpcParticipant,
} from "@/lib/validation/visits";
import { accessOf, canEditVisit } from "@/lib/visits/access";
import { loadVisit, storedPhones } from "@/lib/visits/data";
import { placeError, visitFailed } from "@/lib/visits/form-state";
import { sendVisitMail } from "@/lib/visits/mail";
import { addNotices } from "@/lib/visits/notices";

import { doneQuery } from "../../../done-alerts";

const fail = (key: (typeof E)[keyof typeof E]) => ({ field: null, key, missing: [] });

// One participant through add_visit_participant (docs/app.md, Y5, X5, X6): the same visitor again, also a cancelled
// one, is 23505 on the email field (Y11); then his invitation (Y12).
export async function addParticipantAction(visitId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const sent = participantValues(formData);
  const values = sent.values;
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
  const rows = parseParticipants(values, sent.count, 1);
  if (!rows.ok) {
    return visitFailed(values, rows.errors, rows.countError ? fail(E.invalid) : null);
  }
  if (visit.type !== null) {
    const missing = missingRequirements(rows.rows, visit.type, await storedPhones(supabase, phoneLookups(rows.rows, visit.type)));
    if (Object.keys(missing).length > 0) {
      return visitFailed(values, missing);
    }
  }
  const { data: participantId, error } = await supabase.rpc("add_visit_participant", {
    p_visit_id: visitId,
    p_participant: rpcParticipant(rows.rows[0]),
  });
  if (error !== null) {
    const placed = placeError(visitErrorKey(error.code, error.message), (field) =>
      field === "email" ? participantField(0, "email") : null,
    );
    return visitFailed(values, placed.fieldKeys, placed.formError);
  }
  const notSent = await sendVisitMail(supabase, visitId, addNotices(), actor.displayName, {
    participantIds: [participantId],
  });
  redirect(`${VISITS_PATH}/${visitId}${doneQuery("participantAdded", notSent)}`);
}
