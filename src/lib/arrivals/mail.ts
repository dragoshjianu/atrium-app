import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getTranslations } from "next-intl/server";

import { sendMail } from "@/lib/email/smtp";
import type { Database } from "@/lib/supabase/database.types";
import { dateRange, longDate } from "@/lib/visits/format";

import { approvalsLink } from "./app-url";
import { siteTime } from "./board";

// The email to the host after a notification (docs/app.md, J9): one per notification, plain text in `en`, with the
// number of visitors who wait, the end of the wait in site time and the link to his approvals; no names of visitors
// (Y12). The address comes from account_emails with the caller's JWT (E9). False when it did not go out, also when
// APP_URL is missing or invalid: the board then says to call the host (no resend, IDEA-040).
export async function sendArrivalMail(
  supabase: SupabaseClient<Database>,
  visitId: string,
  count: number,
  waitUntil: string,
): Promise<boolean> {
  const link = approvalsLink({ APP_URL: process.env.APP_URL });
  if (link === null) {
    console.error("mail: APP_URL is missing or invalid");
    return false;
  }
  const { data: visit } = await supabase
    .from("visits")
    .select(
      `host_user_id, start_date, expected_end_date,
       site:sites!visits_site_id_client_id_fkey(name, time_zone),
       type:visit_types!visits_visit_type_id_client_id_fkey(label),
       host:users!visits_host_user_id_client_id_fkey(display_name)`,
    )
    .eq("id", visitId)
    .maybeSingle();
  if (visit === null) return false;
  const { data: emails } = await supabase.rpc("account_emails", { p_user_ids: [visit.host_user_id] });
  const to = (emails ?? []).find((row) => row.user_id === visit.host_user_id)?.email;
  if (!to) return false;

  const t = await getTranslations({ locale: "en", namespace: "mail" });
  const site = visit.site?.name ?? "";
  const until = siteTime(waitUntil, visit.site?.time_zone ?? "UTC");
  const dates = dateRange(visit.start_date, visit.expected_end_date, longDate, (start, end) => t("dateRange", { start, end }));
  const text = [
    t("arrival.hello", { name: visit.host?.display_name ?? "" }),
    "",
    t("arrival.intro", { count, site, until }),
    "",
    t("dates", { value: dates }),
    t("type", { value: visit.type?.label ?? "" }),
    "",
    t("arrival.link", { link }),
    "",
    t("footer"),
  ].join("\n");
  return sendMail({ to, subject: t("arrival.subject", { site }), text: text + "\n" });
}
