import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrent } from "@/lib/auth/current";
import { PLATFORM_CLIENTS_PATH } from "@/lib/auth/nav";
import { pageNumber, pickKey } from "@/lib/validation/fields";

const PAGE_SIZE = 25;
const DONE = ["created", "renamed", "invited"] as const;

// The clients of the platform, read with the platform admin's JWT (docs/app.md, L2, L9). No accounts here:
// a platform admin reads users only with a support session (unit 8).
export default async function ClientsPage({ searchParams }: PageProps<"/platform/clients">) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const done = pickKey(params.done, DONE);
  const { supabase } = await getCurrent();
  const t = await getTranslations("platform");
  const tc = await getTranslations("common");

  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("clients")
    .select("id, name, created_at", { count: "exact" })
    .order("name")
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error !== null) {
    // PGRST103: a page past the end.
    if (error.code === "PGRST103") redirect(PLATFORM_CLIENTS_PATH);
    throw new Error(`clients query failed: ${error.code}`);
  }
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const newButton = (
    <Link href={`${PLATFORM_CLIENTS_PATH}/new`} className={buttonVariants()}>
      {t("clients.new")}
    </Link>
  );

  return (
    <AppPage
      crumbs={[{ label: t("area") }, { label: t("clients.title") }]}
      title={t("clients.title")}
      actions={newButton}
    >
      {done !== null && (
        <Alert>
          <AlertDescription>{t(`clients.done.${done}`)}</AlertDescription>
        </Alert>
      )}
      {data.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{t("clients.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("clients.emptyText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("clients.name")}</TableHead>
              <TableHead>{t("clients.created")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((client) => (
              <TableRow key={client.id}>
                <TableCell>
                  <Link
                    href={`${PLATFORM_CLIENTS_PATH}/${client.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {client.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{client.created_at.slice(0, 10)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {pages > 1 && (
        <Pagination>
          <PaginationContent>
            {page > 1 && (
              <PaginationItem>
                <PaginationPrevious href={`?page=${page - 1}`} text={tc("previous")} />
              </PaginationItem>
            )}
            <PaginationItem className="px-2 text-sm text-muted-foreground">
              {tc("page", { page, pages })}
            </PaginationItem>
            {page < pages && (
              <PaginationItem>
                <PaginationNext href={`?page=${page + 1}`} text={tc("next")} />
              </PaginationItem>
            )}
          </PaginationContent>
        </Pagination>
      )}
    </AppPage>
  );
}
