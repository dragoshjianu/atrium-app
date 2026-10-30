import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSharedKind } from "@/lib/accounts/roles";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { rowId } from "@/lib/validation/fields";

import { AccountNameForm, AssignSiteForm, ClientAdminForm, SiteRolesForm } from "./account-forms";

// An account of the client, for a client-admin (docs/app.md, E1, E2, L2, L9, Q2, Q3): its display name; for an
// individual account the client-admin flag (not on one's own account), and its roles on its site, or a site
// once when it has none. A shared account keeps its site and kind.
export default async function AccountPage({ params }: PageProps<"/client/accounts/[userId]">) {
  const { userId } = await params;
  if (!rowId.safeParse(userId).success) {
    notFound();
  }
  const { supabase, actor } = await getCurrent();
  const [user, member, shared, emails] = await Promise.all([
    supabase.from("users").select("id, display_name, account_type, is_client_admin").eq("id", userId).maybeSingle(),
    supabase.from("site_members").select("site_id, is_responsible, is_host, is_hse").eq("user_id", userId).maybeSingle(),
    supabase.from("site_shared_accounts").select("site_id, kind").eq("user_id", userId).maybeSingle(),
    supabase.rpc("account_emails", { p_user_ids: [userId] }),
  ]);
  for (const result of [user, member, shared, emails]) {
    if (result.error !== null) {
      throw new Error(`account query failed: ${result.error.code}`);
    }
  }
  if (user.data === null) {
    notFound();
  }
  const sites = await supabase.from("sites").select("id, name").order("name").order("id");
  if (sites.error !== null) {
    throw new Error(`sites query failed: ${sites.error.code}`);
  }
  const t = await getTranslations("client");
  const account = user.data;
  const email = emails.data?.[0];
  const siteId = member.data?.site_id ?? shared.data?.site_id;
  const siteName = sites.data.find((s) => s.id === siteId)?.name ?? "";
  const isSelf = account.id === actor.userId;
  const roleLabels = {
    roles: t("newAccount.roles"),
    responsible: t("roles.responsible"),
    host: t("roles.host"),
    hse: t("roles.hse"),
  };

  return (
    <AppPage
      crumbs={[{ label: t("area") }, { label: t("accounts.title"), href: CLIENT_ACCOUNTS_PATH }, { label: account.display_name }]}
      title={account.display_name}
    >
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          {t("account.emailLabel")}: {email?.email}
        </span>
        {email?.invitation_pending && <Badge variant="outline">{t("pending")}</Badge>}
      </p>
      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("account.nameTitle")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AccountNameForm
              userId={account.id}
              displayName={account.display_name}
              labels={{ displayName: t("account.displayName"), submit: t("account.rename") }}
            />
          </CardContent>
        </Card>
        {account.account_type === "individual" && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("account.adminTitle")}</h2>
              </CardTitle>
              <CardDescription>{t("account.adminText")}</CardDescription>
            </CardHeader>
            <CardContent>
              {isSelf ? (
                <p className="text-sm">{t("account.adminSelf")}</p>
              ) : (
                <ClientAdminForm
                  userId={account.id}
                  isClientAdmin={account.is_client_admin}
                  labels={{ clientAdmin: t("roles.clientAdmin"), submit: t("account.adminSave") }}
                />
              )}
            </CardContent>
          </Card>
        )}
        {account.account_type === "individual" && member.data !== null && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("account.siteTitle")}</h2>
              </CardTitle>
              <CardDescription>{t("account.siteText", { site: siteName })}</CardDescription>
            </CardHeader>
            <CardContent>
              <SiteRolesForm
                userId={account.id}
                roles={{
                  isResponsible: member.data.is_responsible,
                  isHost: member.data.is_host,
                  isHse: member.data.is_hse,
                }}
                labels={{ ...roleLabels, submit: t("account.rolesSave") }}
              />
            </CardContent>
          </Card>
        )}
        {account.account_type === "individual" && member.data === null && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("account.assignTitle")}</h2>
              </CardTitle>
              <CardDescription>{t("account.assignText")}</CardDescription>
            </CardHeader>
            <CardContent>
              <AssignSiteForm
                userId={account.id}
                sites={sites.data.map((site) => ({ value: site.id, label: site.name }))}
                labels={{
                  ...roleLabels,
                  site: t("newAccount.site"),
                  placeholder: t("account.sitePlaceholder"),
                  submit: t("account.assign"),
                }}
              />
            </CardContent>
          </Card>
        )}
        {shared.data !== null && isSharedKind(shared.data.kind) && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t(`roles.${shared.data.kind}`)}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm">{t("account.sharedText", { kind: t(`roles.${shared.data.kind}`), site: siteName })}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </AppPage>
  );
}
