import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { ListPagination } from "@/components/list-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { missingKinds, roleKeys } from "@/lib/accounts/roles";
import { editableOnSite } from "@/lib/accounts/site-accounts";
import { getCurrent } from "@/lib/auth/current";
import { SITE_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { pageNumber, pickKey } from "@/lib/validation/fields";

import { SharedInviteForm } from "./shared-invite-form";

const PAGE_SIZE = 25;
const DONE = ["invited", "updated"] as const;

// The accounts of the site-responsible's own site, read with his JWT (docs/app.md, E1, E9, L9, T1 to T3): RLS
// returns the accounts of his site only. A link opens the accounts he may edit (N3); a missing reception or
// security account has its invitation here (E8).
export default async function SiteAccountsPage({ searchParams }: PageProps<"/site/accounts">) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const done = pickKey(params.done, DONE);
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual" || actor.site === null) {
    notFound();
  }
  const siteId = actor.site.siteId;
  const t = await getTranslations("site");
  const tc = await getTranslations("client");

  const from = (page - 1) * PAGE_SIZE;
  const [kinds, users] = await Promise.all([
    supabase.from("site_shared_accounts").select("kind").eq("site_id", siteId),
    supabase
      .from("users")
      .select("id, display_name, is_client_admin", { count: "exact" })
      .order("display_name")
      .order("id")
      .range(from, from + PAGE_SIZE - 1),
  ]);
  if (users.error !== null) {
    // PGRST103: a page past the end.
    if (users.error.code === "PGRST103") redirect(SITE_ACCOUNTS_PATH);
    throw new Error(`accounts query failed: ${users.error.code}`);
  }
  if (kinds.error !== null) {
    throw new Error(`site query failed: ${kinds.error.code}`);
  }
  const ids = users.data.map((user) => user.id);
  const [members, shared, emails] = await Promise.all([
    supabase.from("site_members").select("user_id, is_responsible, is_host, is_hse").in("user_id", ids),
    supabase.from("site_shared_accounts").select("user_id, kind").in("user_id", ids),
    supabase.rpc("account_emails", { p_user_ids: ids }),
  ]);
  if (members.error !== null || shared.error !== null || emails.error !== null) {
    throw new Error(`accounts query failed: ${members.error?.code ?? shared.error?.code ?? emails.error?.code}`);
  }
  const missing = missingKinds(kinds.data);
  const pages = Math.max(1, Math.ceil((users.count ?? 0) / PAGE_SIZE));
  const newButton = (
    <Link href={`${SITE_ACCOUNTS_PATH}/new`} className={buttonVariants()}>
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
      {users.data.length === 0 ? (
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
              <TableHead>{t("accounts.roles")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.data.map((user) => {
              const member = members.data.find((m) => m.user_id === user.id) ?? null;
              const sharedKind = shared.data.find((s) => s.user_id === user.id)?.kind ?? null;
              const email = emails.data.find((e) => e.user_id === user.id);
              const account = { isClientAdmin: user.is_client_admin, member, sharedKind };
              return (
                <TableRow key={user.id}>
                  <TableCell>
                    {editableOnSite(account) ? (
                      <Link
                        href={`${SITE_ACCOUNTS_PATH}/${user.id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {user.display_name}
                      </Link>
                    ) : (
                      <span className="font-medium">{user.display_name}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <span className="flex flex-wrap items-center gap-2">
                      {email?.email}
                      {email?.invitation_pending && <Badge variant="outline">{tc("pending")}</Badge>}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1">
                      {roleKeys(account).map((key) => (
                        <Badge key={key} variant="secondary">
                          {tc(`roles.${key}`)}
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
      <p className="text-sm text-muted-foreground">{t("accounts.readOnly")}</p>
      <ListPagination page={page} pages={pages} />
      {missing.length > 0 && (
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>
              <h2>{t("shared.title")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6">
            {missing.map((kind) => (
              <div key={kind} className="grid gap-3">
                <CardDescription>{t("shared.missingText", { kind: tc(`roles.${kind}`) })}</CardDescription>
                <SharedInviteForm
                  kind={kind}
                  labels={{ form: tc(`roles.${kind}`), email: t("shared.email"), submit: t("shared.invite") }}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </AppPage>
  );
}
