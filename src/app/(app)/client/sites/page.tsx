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
import { missingKinds } from "@/lib/accounts/roles";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_SITES_PATH } from "@/lib/auth/nav";
import { pageNumber, pickKey } from "@/lib/validation/fields";

const PAGE_SIZE = 25;
const DONE = ["created", "createdIncomplete", "updated", "invited"] as const;

// The sites of the client, read with the client-admin's JWT (docs/app.md, E1, E8, L2, L9). A site without its
// reception or security account is shown as incomplete.
export default async function SitesPage({ searchParams }: PageProps<"/client/sites">) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const done = pickKey(params.done, DONE);
  const { supabase } = await getCurrent();
  const t = await getTranslations("client");

  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("sites")
    .select("id, name, address, time_zone, site_shared_accounts(kind)", { count: "exact" })
    .order("name")
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error !== null) {
    // PGRST103: a page past the end.
    if (error.code === "PGRST103") redirect(CLIENT_SITES_PATH);
    throw new Error(`sites query failed: ${error.code}`);
  }
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const newButton = (
    <Link href={`${CLIENT_SITES_PATH}/new`} className={buttonVariants()}>
      {t("sites.new")}
    </Link>
  );

  return (
    <AppPage crumbs={[{ label: t("area") }, { label: t("sites.title") }]} title={t("sites.title")} actions={newButton}>
      {done !== null && (
        <Alert>
          <AlertDescription>{t(`sites.done.${done}`)}</AlertDescription>
        </Alert>
      )}
      {data.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{t("sites.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("sites.emptyText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sites.name")}</TableHead>
              <TableHead>{t("sites.address")}</TableHead>
              <TableHead>{t("sites.timeZone")}</TableHead>
              <TableHead>{t("sites.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((site) => (
              <TableRow key={site.id}>
                <TableCell>
                  <Link
                    href={`${CLIENT_SITES_PATH}/${site.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {site.name}
                  </Link>
                </TableCell>
                <TableCell className="max-w-xs truncate text-muted-foreground">{site.address}</TableCell>
                <TableCell className="text-muted-foreground">{site.time_zone}</TableCell>
                <TableCell>
                  {missingKinds(site.site_shared_accounts).length === 0 ? (
                    <Badge variant="secondary">{t("sites.complete")}</Badge>
                  ) : (
                    <Badge variant="destructive">{t("sites.incomplete")}</Badge>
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
