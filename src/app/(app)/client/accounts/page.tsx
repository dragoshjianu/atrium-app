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
import { roleKeys } from "@/lib/accounts/roles";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { pageNumber, pickKey } from "@/lib/validation/fields";

const PAGE_SIZE = 25;
const DONE = ["invited", "updated"] as const;

// The accounts of the client, read with the client-admin's JWT (docs/app.md, E1, E9, L2, L9): individual and
// shared, with the email from account_emails and a badge while the invitation is pending.
export default async function AccountsPage({ searchParams }: PageProps<"/client/accounts">) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const done = pickKey(params.done, DONE);
  const { supabase } = await getCurrent();
  const t = await getTranslations("client");

  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("users")
    .select("id, display_name, is_client_admin", { count: "exact" })
    .order("display_name")
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error !== null) {
    // PGRST103: a page past the end.
    if (error.code === "PGRST103") redirect(CLIENT_ACCOUNTS_PATH);
    throw new Error(`accounts query failed: ${error.code}`);
  }
  const ids = data.map((user) => user.id);
  const [members, shared, emails] = await Promise.all([
    supabase.from("site_members").select("user_id, site_id, is_responsible, is_host, is_hse").in("user_id", ids),
    supabase.from("site_shared_accounts").select("user_id, site_id, kind").in("user_id", ids),
    supabase.rpc("account_emails", { p_user_ids: ids }),
  ]);
  if (members.error !== null || shared.error !== null || emails.error !== null) {
    throw new Error(`accounts query failed: ${members.error?.code ?? shared.error?.code ?? emails.error?.code}`);
  }
  const siteIds = [...new Set([...members.data, ...shared.data].map((row) => row.site_id))];
  const sites = await supabase.from("sites").select("id, name").in("id", siteIds);
  if (sites.error !== null) {
    throw new Error(`sites query failed: ${sites.error.code}`);
  }
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const newButton = (
    <Link href={`${CLIENT_ACCOUNTS_PATH}/new`} className={buttonVariants()}>
      {t("accounts.new")}
    </Link>
  );

  return (
    <AppPage
      crumbs={[{ label: t("area") }, { label: t("accounts.title") }]}
      title={t("accounts.title")}
      actions={newButton}
    >
      {done !== null && (
        <Alert>
          <AlertDescription>{t(`accounts.done.${done}`)}</AlertDescription>
        </Alert>
      )}
      {data.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{t("accounts.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("accounts.emptyText")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("accounts.name")}</TableHead>
              <TableHead>{t("accounts.email")}</TableHead>
              <TableHead>{t("accounts.site")}</TableHead>
              <TableHead>{t("accounts.roles")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((user) => {
              const member = members.data.find((m) => m.user_id === user.id) ?? null;
              const sharedRow = shared.data.find((s) => s.user_id === user.id) ?? null;
              const siteId = member?.site_id ?? sharedRow?.site_id;
              const site = sites.data.find((s) => s.id === siteId);
              const email = emails.data.find((e) => e.user_id === user.id);
              const keys = roleKeys({ isClientAdmin: user.is_client_admin, member, sharedKind: sharedRow?.kind ?? null });
              return (
                <TableRow key={user.id}>
                  <TableCell>
                    <Link
                      href={`${CLIENT_ACCOUNTS_PATH}/${user.id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {user.display_name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <span className="flex flex-wrap items-center gap-2">
                      {email?.email}
                      {email?.invitation_pending && <Badge variant="outline">{t("pending")}</Badge>}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{site?.name ?? t("accounts.noSite")}</TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1">
                      {keys.map((key) => (
                        <Badge key={key} variant="secondary">
                          {t(`roles.${key}`)}
                        </Badge>
                      ))}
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
