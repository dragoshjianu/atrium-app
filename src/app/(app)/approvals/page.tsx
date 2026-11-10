import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { ArrivalAlerts } from "@/components/arrival-alerts";
import { AutoRefresh } from "@/components/auto-refresh";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { boardState, compareVisits, siteTime, type BoardState } from "@/lib/arrivals/board";
import { loadDay, loadSiteZone, type DayVisit } from "@/lib/arrivals/data";
import { getCurrent } from "@/lib/auth/current";
import { siteToday } from "@/lib/validation/visits";
import { longDate, timeRange } from "@/lib/visits/format";

import { approveAllAction } from "./actions";
import { RefuseDialog } from "./refuse-dialog";

const DECIDED: BoardState[] = ["approved", "onSite", "checkedOut", "refused", "sentAway"];

type Row = { id: string; arrivalId: string; name: string; company: string | null; state: BoardState; status: string };

// The approvals of the host (docs/app.md, J12, K8): the arrivals of today of his own visits, Waiting and Decided today.
// Per visit "Approve all waiting (n)" without a dialog; Refuse per participant in a dialog with the active reasons;
// after the wait Approve is gone and Refuse stays (unit 6). Times in the time zone of the site; refreshed every 15
// seconds.
export default async function ApprovalsPage({ searchParams }: PageProps<"/approvals">) {
  const params = await searchParams;
  const { supabase, actor } = await getCurrent();
  const t = await getTranslations("approvals");
  const ta = await getTranslations("arrivals");
  const siteId = actor.kind === "individual" ? actor.site?.siteId : undefined;
  const site = siteId === undefined ? null : await loadSiteZone(supabase, siteId);
  const zone = site?.time_zone ?? "UTC";
  const now = new Date();
  const today = siteToday(zone, now);
  const [day, reasons] = await Promise.all([
    siteId === undefined ? Promise.resolve([] as DayVisit[]) : loadDay(supabase, siteId, today, actor.userId),
    supabase.from("host_refusal_reasons").select("id, label").eq("is_active", true).order("label").order("id"),
  ]);
  if (reasons.error !== null) throw new Error(`reasons query failed: ${reasons.error.code}`);
  const reasonItems = reasons.data.map((r) => ({ value: r.id, label: r.label }));

  const cards = [...day].sort(compareVisits).map((visit) => {
    const rows: Row[] = [];
    for (const p of visit.participants) {
      if (p.arrival === null) continue;
      const state = boardState(p.status, p.arrival, now);
      if (state === null) continue;
      const until = p.arrival.waitExpiresAt ? siteTime(p.arrival.waitExpiresAt, zone) : "";
      const since = p.arrival.checkedInAt ? siteTime(p.arrival.checkedInAt, zone) : "";
      const status = state === "noAnswer" ? t("noAnswer") : ta(`state.${state}`, { until, since });
      rows.push({ id: p.id, arrivalId: p.arrival.id, name: p.name, company: p.company, state, status });
    }
    const times = timeRange(visit.startTime, visit.endTime);
    return {
      id: visit.id,
      title: [times === null ? ta("allDay") : ta("timeRange", times), visit.type].join(" · "),
      waiting: rows.filter((r) => r.state === "waiting" || r.state === "noAnswer"),
      decided: rows.filter((r) => DECIDED.includes(r.state)),
    };
  });
  const waiting = cards.filter((c) => c.waiting.length > 0);
  const decided = cards.filter((c) => c.decided.length > 0);

  const table = (rows: Row[], refuse: boolean) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{ta("column.name")}</TableHead>
          <TableHead>{ta("column.company")}</TableHead>
          <TableHead>{ta("column.state")}</TableHead>
          {refuse && <TableHead>{ta("column.actions")}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="font-medium">{row.name}</TableCell>
            <TableCell>{row.company}</TableCell>
            <TableCell>
              <Badge variant={row.state === "noAnswer" || row.state === "refused" ? "destructive" : "secondary"}>{row.status}</Badge>
            </TableCell>
            {refuse && (
              <TableCell>
                <RefuseDialog
                  arrivalId={row.arrivalId}
                  name={row.name}
                  reasons={reasonItems}
                  labels={{
                    open: t.raw("refuse.open") as string,
                    title: t.raw("refuse.title") as string,
                    text: t("refuse.text"),
                    reason: t("refuse.reason"),
                    none: t("refuse.none"),
                    confirm: t("refuse.confirm"),
                    cancel: t("refuse.cancel"),
                  }}
                />
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  return (
    <AppPage crumbs={[{ label: t("title") }]} title={t("title")}>
      <AutoRefresh />
      {site !== null && <p className="text-sm text-muted-foreground">{ta("subtitle", { site: site.name, date: longDate(today) })}</p>}
      <ArrivalAlerts params={params} />
      <section aria-label={t("waiting")} className="flex flex-col gap-4">
        <h2 className="font-heading text-lg font-semibold">{t("waiting")}</h2>
        {waiting.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
              <EmptyDescription>{t("emptyText")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          waiting.map((card) => {
            const open = card.waiting.filter((r) => r.state === "waiting").length;
            return (
              <Card key={card.id} role="region" aria-label={card.title}>
                <CardHeader>
                  <CardTitle>{card.title}</CardTitle>
                  <CardDescription>{t("waitingText")}</CardDescription>
                  {open > 0 && (
                    <CardAction>
                      <form action={approveAllAction}>
                        <input type="hidden" name="visit" value={card.id} />
                        <Button type="submit" size="sm">
                          {t("approveAll", { count: open })}
                        </Button>
                      </form>
                    </CardAction>
                  )}
                </CardHeader>
                <CardContent>{table(card.waiting, true)}</CardContent>
              </Card>
            );
          })
        )}
      </section>
      {decided.length > 0 && (
        <section aria-label={t("decided")} className="flex flex-col gap-4">
          <h2 className="font-heading text-lg font-semibold">{t("decided")}</h2>
          {decided.map((card) => (
            <Card key={card.id} role="region" aria-label={`${t("decided")}: ${card.title}`}>
              <CardHeader>
                <CardTitle>{card.title}</CardTitle>
              </CardHeader>
              <CardContent>{table(card.decided, false)}</CardContent>
            </Card>
          ))}
        </section>
      )}
    </AppPage>
  );
}
