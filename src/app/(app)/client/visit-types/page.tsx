import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { ListPagination } from "@/components/list-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_VISIT_TYPES_PATH } from "@/lib/auth/nav";
import { requirementsOf } from "@/lib/validation/catalogs";
import { pageNumber, pickKey } from "@/lib/validation/fields";

const PAGE_SIZE = 25;
const DONE = ["created", "updated", "deleted"] as const;

// The visit types of the client, read with the client-admin's JWT (docs/app.md, E1, U1, U6): 25 per page, by
// label, inactive types included.
export default async function VisitTypesPage({ searchParams }: PageProps<"/client/visit-types">) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const done = pickKey(params.done, DONE);
  const { supabase } = await getCurrent();
  const t = await getTranslations("client");

  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("visit_types")
    .select(
      "id, code, label, zone, is_active, requires_email, requires_phone, requires_company, requires_vehicle_plate, requires_identity_document",
      { count: "exact" },
    )
    .order("label")
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error !== null) {
    // PGRST103: a page past the end.
    if (error.code === "PGRST103") redirect(CLIENT_VISIT_TYPES_PATH);
    throw new Error(`visit types query failed: ${error.code}`);
  }
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const newButton = (
    <Link href={`${CLIENT_VISIT_TYPES_PATH}/new`} className={buttonVariants()}>
      {t("visitTypes.new")}
    </Link>
  );

  return (
    <AppPage
      crumbs={[{ label: t("area") }, { label: t("visitTypes.title") }]}
      title={t("visitTypes.title")}
      actions={newButton}
    >
      {done !== null && (
        <Alert>
          <AlertDescription>{t(`visitTypes.done.${done}`)}</AlertDescription>
        </Alert>
      )}
      {data.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{t("visitTypes.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("visitTypes.emptyText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("visitTypes.label")}</TableHead>
              <TableHead>{t("visitTypes.code")}</TableHead>
              <TableHead>{t("visitTypes.zone")}</TableHead>
              <TableHead>{t("visitTypes.requirements")}</TableHead>
              <TableHead>{t("visitTypes.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((type) => (
              <TableRow key={type.id}>
                <TableCell>
                  <Link
                    href={`${CLIENT_VISIT_TYPES_PATH}/${type.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {type.label}
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{type.code}</TableCell>
                <TableCell>{t(`zones.${type.zone === "gate" ? "gate" : "office"}`)}</TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1">
                    {requirementsOf(type).map((field) => (
                      <Badge key={field} variant="outline">
                        {t(`requirements.${field}`)}
                      </Badge>
                    ))}
                  </span>
                </TableCell>
                <TableCell>
                  {type.is_active ? (
                    <Badge variant="secondary">{t("catalog.active")}</Badge>
                  ) : (
                    <Badge variant="outline">{t("catalog.inactive")}</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ListPagination page={page} pages={pages} />
    </AppPage>
  );
}
