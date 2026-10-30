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
import { CLIENT_REFUSAL_REASONS_PATH } from "@/lib/auth/nav";
import { pageNumber, pickKey } from "@/lib/validation/fields";

const PAGE_SIZE = 25;
const DONE = ["created", "updated", "deleted"] as const;

// The refusal reasons of the client, read with the client-admin's JWT (docs/app.md, E1, U1, U6): 25 per page, by
// label, inactive reasons included.
export default async function RefusalReasonsPage({ searchParams }: PageProps<"/client/refusal-reasons">) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const done = pickKey(params.done, DONE);
  const { supabase } = await getCurrent();
  const t = await getTranslations("client");

  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("host_refusal_reasons")
    .select("id, code, label, is_active", { count: "exact" })
    .order("label")
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error !== null) {
    // PGRST103: a page past the end.
    if (error.code === "PGRST103") redirect(CLIENT_REFUSAL_REASONS_PATH);
    throw new Error(`refusal reasons query failed: ${error.code}`);
  }
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const newButton = (
    <Link href={`${CLIENT_REFUSAL_REASONS_PATH}/new`} className={buttonVariants()}>
      {t("reasons.new")}
    </Link>
  );

  return (
    <AppPage crumbs={[{ label: t("area") }, { label: t("reasons.title") }]} title={t("reasons.title")} actions={newButton}>
      {done !== null && (
        <Alert>
          <AlertDescription>{t(`reasons.done.${done}`)}</AlertDescription>
        </Alert>
      )}
      {data.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{t("reasons.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("reasons.emptyText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("catalog.label")}</TableHead>
              <TableHead>{t("catalog.code")}</TableHead>
              <TableHead>{t("visitTypes.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((reason) => (
              <TableRow key={reason.id}>
                <TableCell>
                  <Link
                    href={`${CLIENT_REFUSAL_REASONS_PATH}/${reason.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {reason.label}
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{reason.code}</TableCell>
                <TableCell>
                  {reason.is_active ? (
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
