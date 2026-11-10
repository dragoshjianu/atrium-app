import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { ArrivalAlerts } from "@/components/arrival-alerts";
import { AutoRefresh } from "@/components/auto-refresh";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  boardState,
  compareVisits,
  counters,
  isOverdue,
  rowActions,
  siteTime,
  type BoardAction,
  type BoardState,
  type BulkKind,
  type Desk,
} from "@/lib/arrivals/board";
import { loadCurrentNotice, loadDay, loadEarlierCheckIns, loadSiteZone } from "@/lib/arrivals/data";
import { getCurrent } from "@/lib/auth/current";
import { isReception } from "@/lib/auth/nav";
import { siteToday } from "@/lib/validation/visits";
import { longDate, shortDate, timeRange } from "@/lib/visits/format";

import { boardAction } from "./actions";
import { Board, type BoardRow, type BoardVisit } from "./board";

const TONE: Record<BoardState, BoardRow["tone"]> = {
  expected: "outline",
  waiting: "secondary",
  noAnswer: "destructive",
  approved: "default",
  onSite: "default",
  checkedOut: "secondary",
  refused: "destructive",
  sentAway: "secondary",
  blocked: "destructive",
};

const ACTIONS: BoardAction[] = ["notice", "notify", "notifyAgain", "sendAway", "checkIn", "checkOut"];
const BULK: BulkKind[] = ["notify", "checkIn", "checkOut"];

// The board of the day at the desk's site (docs/app.md, J8, J10, J11, K2 to K7, K12): the office visits of today, not
// cancelled, with the counters, the actions the desk may take, and the arrivals still checked in from an earlier day.
// Times are in the time zone of the site; refreshed every 15 seconds.
export default async function ArrivalsPage({ searchParams }: PageProps<"/arrivals">) {
  const params = await searchParams;
  const { supabase, actor } = await getCurrent();
  const siteId = actor.kind === "shared" ? actor.siteId : actor.kind === "individual" ? actor.site?.siteId : undefined;
  const site = siteId === undefined ? null : await loadSiteZone(supabase, siteId);
  if (siteId === undefined || site === null) notFound();
  const t = await getTranslations("arrivals");
  const desk: Desk = isReception(actor) ? "reception" : "responsible";
  const now = new Date();
  const zone = site.time_zone;
  const today = siteToday(zone, now);
  const nowTime = siteTime(now, zone);
  const [day, notice, earlier] = await Promise.all([
    loadDay(supabase, siteId, today),
    loadCurrentNotice(supabase),
    loadEarlierCheckIns(supabase, siteId, today),
  ]);

  const states: BoardState[] = [];
  const visits: BoardVisit[] = [...day]
    .sort(compareVisits)
    .map((visit) => {
      const times = timeRange(visit.startTime, visit.endTime);
      const rows: BoardRow[] = [];
      for (const p of visit.participants) {
        const state = boardState(p.status, p.arrival, now);
        if (state === null) continue;
        states.push(state);
        const needsNotice = notice !== null && p.consentVersion !== notice.version;
        const flags = { noNotice: notice === null, needsNotice, needsDocument: visit.needsDocument };
        const marks: string[] = [];
        if (needsNotice && (state === "expected" || state === "noAnswer" || state === "sentAway")) marks.push(t("mark.notice"));
        if (visit.needsDocument && state !== "onSite" && state !== "checkedOut" && state !== "refused") {
          marks.push(t("mark.document"));
        }
        if (
          state === "onSite" &&
          isOverdue({ arrivalDate: today, today, lastDay: visit.endDate, endTime: visit.endTime, nowTime })
        ) {
          marks.push(t("mark.overdue"));
        }
        const until = p.arrival?.waitExpiresAt ? siteTime(p.arrival.waitExpiresAt, zone) : "";
        const since = p.arrival?.checkedInAt ? siteTime(p.arrival.checkedInAt, zone) : "";
        rows.push({
          participantId: p.id,
          arrivalId: p.arrival?.id ?? null,
          name: p.name,
          company: p.company,
          plate: p.plate,
          status: t(`state.${state}`, { until, since }),
          tone: TONE[state],
          marks,
          actions: rowActions(state, desk, flags),
        });
      }
      return {
        id: visit.id,
        title: [times === null ? t("allDay") : t("timeRange", times), visit.type].join(" · "),
        host: t("host", { name: visit.host }),
        rows,
      };
    })
    .filter((visit) => visit.rows.length > 0);
  const count = counters(states);
  const updated = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(now);

  return (
    <AppPage crumbs={[{ label: t("title") }]} title={t("title")}>
      <AutoRefresh />
      <p className="text-sm text-muted-foreground">
        {t("subtitle", { site: site.name, date: longDate(today) })} · {t("updated", { time: updated })}
      </p>
      <ArrivalAlerts params={params} />
      {notice === null && (
        <Alert variant="destructive">
          <AlertDescription>{t(desk === "reception" ? "noNotice" : "noNoticeResponsible")}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-3" role="group" aria-label={t("counters")}>
        {(["expected", "waiting", "onSite"] as const).map((key) => (
          <Card key={key} size="sm">
            <CardHeader>
              <CardDescription>{t(`counter.${key}`)}</CardDescription>
              <div className="font-heading text-3xl font-semibold tabular-nums" aria-label={`${t(`counter.${key}`)}: ${count[key]}`}>
                {count[key]}
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
      {visits.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyText")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Board
          visits={visits}
          notice={notice}
          labels={{
            select: t.raw("select") as string,
            name: t("column.name"),
            company: t("column.company"),
            plate: t("column.plate"),
            state: t("column.state"),
            actions: t("column.actions"),
            more: t.raw("more") as string,
            action: Object.fromEntries(ACTIONS.map((a) => [a, t(`action.${a}`)])) as Record<BoardAction, string>,
            bar: Object.fromEntries(BULK.map((k) => [k, t.raw(`bar.${k}`) as string])) as Record<BulkKind, string>,
            chosen: t.raw("chosen") as string,
            notice: {
              open: t("action.notice"),
              title: notice === null ? "" : t("notice.title", { version: notice.version }),
              text: t("notice.text"),
              accept: t("notice.accept"),
              cancel: t("notice.cancel"),
            },
          }}
        />
      )}
      {earlier.length > 0 && (
        <Card role="region" aria-label={t("earlier.title")}>
          <CardHeader>
            <CardTitle>{t("earlier.title")}</CardTitle>
            <CardDescription>{t("earlier.text")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("column.name")}</TableHead>
                  <TableHead>{t("column.company")}</TableHead>
                  <TableHead>{t("earlier.visit")}</TableHead>
                  <TableHead>{t("column.state")}</TableHead>
                  <TableHead>{t("column.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {earlier.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">{a.name}</TableCell>
                    <TableCell>{a.company}</TableCell>
                    <TableCell>{t("earlier.visitText", { type: a.type, host: a.host })}</TableCell>
                    <TableCell>
                      <span className="flex flex-wrap gap-1">
                        <Badge>
                          {t("earlier.since", {
                            date: shortDate(a.arrivalDate),
                            time: a.checkedInAt === null ? "" : siteTime(a.checkedInAt, zone),
                          })}
                        </Badge>
                        <Badge variant="outline">{t("mark.overdue")}</Badge>
                      </span>
                    </TableCell>
                    <TableCell>
                      <form action={boardAction}>
                        <input type="hidden" name="kind" value="checkOutEarlier" />
                        <input type="hidden" name="id" value={a.id} />
                        <Button type="submit" size="sm">
                          {t("action.checkOut")}
                        </Button>
                      </form>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </AppPage>
  );
}
