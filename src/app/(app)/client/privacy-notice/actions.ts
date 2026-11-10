"use server";

import { redirect } from "next/navigation";

import { loadCurrentNotice } from "@/lib/arrivals/data";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_PRIVACY_NOTICE_PATH, isClientAdmin } from "@/lib/auth/nav";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { arrivalErrorKey, E } from "@/lib/validation/errors";
import { fieldErrors, V, type FormState } from "@/lib/validation/fields";
import { noticeBody, noticeSchema } from "@/lib/validation/notice";
import { failedForm } from "@/lib/validation/translate";

// J1, J3, K9, K11: a new version of the client's privacy notice, behind the confirmation of its form. The trigger
// numbers it (the highest of the client plus one) and refuses a text equal to the current version; nothing is updated
// or deleted. The generated Insert type requires the version, which the column grant refuses: the row is built
// without it and cast once.
export async function publishNoticeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const body = noticeBody(formData.get("body"));
  const values = { body: typeof formData.get("body") === "string" ? String(formData.get("body")) : "" };
  const { supabase, actor } = await getCurrent();
  if (!isClientAdmin(actor) || actor.kind !== "individual") {
    return failedForm(values, {}, E.forbidden);
  }
  const current = await loadCurrentNotice(supabase);
  const parsed = noticeSchema(current?.body ?? null).safeParse(body);
  if (!parsed.success) {
    return failedForm(values, { body: fieldErrors(parsed.error)[""] ?? V.invalid });
  }
  const row: Omit<TablesInsert<"visitor_privacy_notices">, "version" | "id" | "created_at"> = {
    client_id: actor.clientId,
    body: parsed.data,
    created_by: actor.userId,
  };
  const { error } = await supabase.from("visitor_privacy_notices").insert(row as TablesInsert<"visitor_privacy_notices">);
  if (error !== null) {
    const key = arrivalErrorKey(error.code, error.message);
    return key === E.noticeSame ? failedForm(values, { body: V.noticeSame }) : failedForm(values, {}, key);
  }
  redirect(`${CLIENT_PRIVACY_NOTICE_PATH}?done=published`);
}
