import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSharedKind } from "@/lib/accounts/roles";
import { editableOnSite } from "@/lib/accounts/site-accounts";
import { getCurrent } from "@/lib/auth/current";
import { SITE_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { rowId } from "@/lib/validation/fields";

import { MemberRolesForm, SiteAccountNameForm } from "./account-forms";

// An account of the site-responsible's own site (docs/app.md, E2, L9, T5): its display name, and host and HSE
// for an individual account. notFound() for an account he may not edit (N3): a client-admin, a responsible
// (also himself), or an account RLS does not show him.
export default async function SiteAccountPage({ params }: PageProps<"/site/accounts/[userId]">) {
  const { userId } = await params;
  if (!rowId.safeParse(userId).success) {
    notFound();
  }
  const { supabase } = await getCurrent();
  const [user, member, shared, emails] = await Promise.all([
    supabase.from("users").select("id, display_name, account_type, is_client_admin").eq("id", userId).maybeSingle(),
    supabase.from("site_members").select("is_responsible, is_host, is_hse").eq("user_id", userId).maybeSingle(),
    supabase.from("site_shared_accounts").select("kind").eq("user_id", userId).maybeSingle(),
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
  const account = user.data;
  const sharedKind = shared.data?.kind ?? null;
  if (!editableOnSite({ isClientAdmin: account.is_client_admin, member: member.data, sharedKind })) {
    notFound();
  }
  const t = await getTranslations("site");
  const tc = await getTranslations("client");
  const email = emails.data?.[0];

  return (
    <AppPage
      crumbs={[{ label: t("area") }, { label: t("accounts.title"), href: SITE_ACCOUNTS_PATH }, { label: account.display_name }]}
      title={account.display_name}
    >
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          {t("account.emailLabel")}: {email?.email}
        </span>
        {email?.invitation_pending && <Badge variant="outline">{tc("pending")}</Badge>}
      </p>
      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("account.nameTitle")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SiteAccountNameForm
              userId={account.id}
              displayName={account.display_name}
              labels={{ displayName: t("account.displayName"), submit: t("account.rename") }}
            />
          </CardContent>
        </Card>
        {member.data !== null && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{t("account.rolesTitle")}</h2>
              </CardTitle>
              <CardDescription>{t("account.rolesText")}</CardDescription>
            </CardHeader>
            <CardContent>
              <MemberRolesForm
                userId={account.id}
                roles={{ isHost: member.data.is_host, isHse: member.data.is_hse }}
                labels={{
                  roles: t("account.rolesTitle"),
                  host: tc("roles.host"),
                  hse: tc("roles.hse"),
                  submit: t("account.rolesSave"),
                }}
              />
            </CardContent>
          </Card>
        )}
        {isSharedKind(sharedKind) && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{tc(`roles.${sharedKind}`)}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm">{t("account.sharedText", { kind: tc(`roles.${sharedKind}`) })}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </AppPage>
  );
}
