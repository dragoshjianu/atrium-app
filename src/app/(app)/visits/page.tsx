import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { ListPagination } from "@/components/list-pagination";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrent } from "@/lib/auth/current";
import { isClientAdmin, VISITS_PATH } from "@/lib/auth/nav";
import { pageNumber } from "@/lib/validation/fields";
import { dateRange, shortDate, timeRange } from "@/lib/visits/format";

import { DoneAlerts } from "./done-alerts";

const PAGE_SIZE = 25;

// The visits the actor can read (docs/app.md, Y4, Y11, X13): client-admins the whole client, site-responsibles their
// site, hosts their own visits; 25 per page, by start date, newest first, then id; cancelled and gate visits marked.
export default async function VisitsPage({ searchParams }: PageProps<"/visits">) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const { supabase, actor } = await getCurrent();
  const t = await getTranslations("visits");
  const showSite = isClientAdmin(actor);

  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("visits")
    .select(
      `id, start_date, expected_end_date, expected_start_time, expected_end_time, cancelled_at,
       site:sites!visits_site_id_client_id_fkey(name),
       host:users!visits_host_user_id_client_id_fkey(display_name),
       type:visit_types!visits_visit_type_id_client_id_fkey(label, zone),
       visit_participants(status)`,
      { count: "exact" },
    )
    .order("start_date", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error !== null) {
    if (error.code === "PGRST103") redirect(VISITS_PATH);
    throw new Error(`visits query failed: ${error.code}`);
  }
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const newButton = (
    <Link href={`${VISITS_PATH}/new`} className={buttonVariants()}>
      {t("new")}
    </Link>
  );
  const join = (start: string, end: string) => t("dateRange", { start, end });

  return (
    <AppPage crumbs={[{ label: t("title") }]} title={t("title")} actions={newButton}>
      <DoneAlerts done={params.done} mail={params.mail} />
      {data.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("dates")}</TableHead>
              <TableHead>{t("times")}</TableHead>
              {showSite && <TableHead>{t("site")}</TableHead>}
              <TableHead>{t("host")}</TableHead>
              <TableHead>{t("type")}</TableHead>
              <TableHead>{t("participants")}</TableHead>
              <TableHead>{t("status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((visit) => {
              const times = timeRange(visit.expected_start_time, visit.expected_end_time);
              const active = visit.visit_participants.filter((p) => p.status !== "cancelled").length;
              return (
                <TableRow key={visit.id}>
                  <TableCell>
                    <Link href={`${VISITS_PATH}/${visit.id}`} className="font-medium underline-offset-4 hover:underline">
                      {dateRange(visit.start_date, visit.expected_end_date, shortDate, join)}
                    </Link>
                  </TableCell>
                  <TableCell>{times === null ? t("noTimes") : t("timeRange", times)}</TableCell>
                  {showSite && <TableCell>{visit.site?.name}</TableCell>}
                  <TableCell>{visit.host?.display_name}</TableCell>
                  <TableCell>{visit.type?.label}</TableCell>
                  <TableCell>{t("participantCount", { count: active })}</TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1">
                      {visit.cancelled_at !== null && <Badge variant="outline">{t("cancelled")}</Badge>}
                      {visit.type?.zone === "gate" && <Badge variant="secondary">{t("gate")}</Badge>}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <ListPagination page={page} pages={pages} />
    </AppPage>
  );
}
