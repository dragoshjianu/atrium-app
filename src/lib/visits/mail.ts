import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getTranslations } from "next-intl/server";

import { sendMail, type MailMessage } from "@/lib/email/smtp";
import type { Database } from "@/lib/supabase/database.types";

import { loadParticipants, loadVisit, type LoadedVisit, type VisitParticipant } from "./data";
import { dateRange, longDate, timeRange } from "./format";
import { sendInOrder, type NoticePlan } from "./notices";

// The emails of step 6a (docs/app.md, Y12, X9 to X11): plain text in `en`, from the catalog, sent by the server
// action after its write. Addresses are read with the caller's JWT: the visitors' through visitor_contacts (RLS
// through the participation), the hosts' through account_emails (E9). No purpose, no names of visitors to a host,
// no link.

type Client = SupabaseClient<Database>;

// The participants a plan writes to: given ones (an added or a cancelled participant, or the ones that were expected
// before a cancellation), or else every expected one.
export type Recipients = { participantIds?: string[]; participants?: VisitParticipant[] };

export async function sendVisitMail(
  supabase: Client,
  visitId: string,
  plan: NoticePlan,
  actorName: string,
  recipients: Recipients = {},
): Promise<number> {
  if (plan.visitors === null && plan.hosts.length === 0) return 0;
  const visit = await loadVisit(supabase, visitId);
  if (visit === null) return 0;
  const client = await supabase.from("clients").select("name").eq("id", visit.client_id).maybeSingle();
  const clientName = client.data?.name ?? "";
  const t = await getTranslations({ locale: "en", namespace: "mail" });

  const dates = dateRange(visit.start_date, visit.expected_end_date, longDate, (start, end) => t("dateRange", { start, end }));
  const range = timeRange(visit.expected_start_time, visit.expected_end_time);
  const times = range === null ? t("noTimes") : t("timeRange", range);
  const site = visit.site?.name ?? "";
  const expected = visit.participants.filter((p) => p.status === "expected");

  const messages: MailMessage[] = [];
  if (plan.hosts.length > 0) {
    const ids = plan.hosts.map((h) => h.userId);
    const { data } = await supabase.rpc("account_emails", { p_user_ids: ids });
    const emails = new Map((data ?? []).map((row) => [row.user_id, row.email]));
    const count = recipients.participants?.length ?? expected.length;
    for (const { userId, notice } of plan.hosts) {
      const to = emails.get(userId);
      if (!to) continue;
      const vars = { actor: actorName, site };
      messages.push({
        to,
        subject: t(`host.${notice}.subject`, vars),
        text: lines([
          t(`host.${notice}.intro`, vars),
          "",
          t("dates", { value: dates }),
          t("times", { value: times }),
          t("type", { value: visit.type?.label ?? "" }),
          t("participants", { count: String(count) }),
          "",
          t("footer"),
        ]),
      });
    }
  }
  if (plan.visitors !== null) {
    const notice = plan.visitors;
    const targets = recipients.participants
      ?? (recipients.participantIds
        ? visit.participants.filter((p) => recipients.participantIds?.includes(p.id))
        : expected);
    for (const p of targets) {
      if (p.email === null || p.firstName === null) continue;
      const vars = { site, client: clientName };
      const details =
        notice === "cancelled"
          ? [t("dates", { value: dates })]
          : [
              t("address", { value: visit.site?.address ?? "" }),
              t("dates", { value: dates }),
              t("times", { value: times }),
              t("hostField", { value: visit.host?.display_name ?? "" }),
              "",
              t("visitor.privacy", { client: clientName }),
            ];
      messages.push({
        to: p.email,
        subject: t(`visitor.${notice}.subject`, vars),
        text: lines([t("visitor.hello", { name: p.firstName }), "", t(`visitor.${notice}.intro`, vars), "", ...details, "", t("footer")]),
      });
    }
  }
  return sendInOrder(messages, sendMail);
}

function lines(parts: string[]): string {
  return parts.join("\n") + "\n";
}

// The participants that are expected now, read before a cancellation turns them cancelled.
export async function expectedParticipants(supabase: Client, visitId: string): Promise<VisitParticipant[]> {
  return (await loadParticipants(supabase, visitId)).filter((p) => p.status === "expected");
}

export type { LoadedVisit };
