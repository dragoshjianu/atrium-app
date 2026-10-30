import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SHARED_KINDS } from "@/lib/accounts/roles";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_ACCOUNTS_PATH, CLIENT_SITES_PATH } from "@/lib/auth/nav";
import { rowId } from "@/lib/validation/fields";

import { SharedInviteForm, SiteForm } from "./site-forms";

// A site of the client, for a client-admin: its fields, and its reception and security accounts, with a new
// invitation for a missing one (docs/app.md, E1, E8, L2, L9), and the link to its setting overrides (U2).
export default async function SitePage({ params }: PageProps<"/client/sites/[siteId]">) {
  const { siteId } = await params;
  if (!rowId.safeParse(siteId).success) {
    notFound();
  }
  const { supabase } = await getCurrent();
  const [site, shared] = await Promise.all([
    supabase.from("sites").select("id, name, address, time_zone").eq("id", siteId).maybeSingle(),
    supabase.from("site_shared_accounts").select("kind, user_id").eq("site_id", siteId),
  ]);
  if (site.error !== null || shared.error !== null) {
    throw new Error(`site query failed: ${site.error?.code ?? shared.error?.code}`);
  }
  if (site.data === null) {
    notFound();
  }
  const siteRow = site.data;
  const ids = shared.data.map((row) => row.user_id);
  const [users, emails] = await Promise.all([
    supabase.from("users").select("id, display_name").in("id", ids),
    supabase.rpc("account_emails", { p_user_ids: ids }),
  ]);
  if (users.error !== null || emails.error !== null) {
    throw new Error(`site accounts query failed: ${users.error?.code ?? emails.error?.code}`);
  }
  const t = await getTranslations("client");

  return (
    <AppPage
      crumbs={[{ label: t("area") }, { label: t("sites.title"), href: CLIENT_SITES_PATH }, { label: siteRow.name }]}
      title={siteRow.name}
      actions={
        <Link href={`${CLIENT_SITES_PATH}/${siteRow.id}/settings`} className={buttonVariants({ variant: "outline" })}>
          {t("site.settings")}
        </Link>
      }
    >
      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("site.detailsTitle")}</h2>
            </CardTitle>
            <CardDescription>{t("site.timeZoneText")}</CardDescription>
          </CardHeader>
          <CardContent>
            <SiteForm
              site={{
                id: siteRow.id,
                name: siteRow.name,
                address: siteRow.address,
                timeZone: siteRow.time_zone,
              }}
              labels={{
                name: t("newSite.name"),
                address: t("newSite.address"),
                timeZone: t("newSite.timeZone"),
                timeZonePlaceholder: t("newSite.timeZonePlaceholder"),
                timeZoneEmpty: t("newSite.timeZoneEmpty"),
                submit: t("site.save"),
              }}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("site.sharedTitle")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {SHARED_KINDS.map((kind) => {
              const row = shared.data.find((r) => r.kind === kind);
              const user = users.data.find((u) => u.id === row?.user_id);
              const email = emails.data.find((e) => e.user_id === row?.user_id);
              return (
                <section key={kind} className="flex flex-col gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-medium">
                    {t(`roles.${kind}`)}
                    {row === undefined && <Badge variant="destructive">{t("site.missing")}</Badge>}
                    {email?.invitation_pending && <Badge variant="outline">{t("pending")}</Badge>}
                  </h3>
                  {row === undefined ? (
                    <>
                      <p className="text-sm text-muted-foreground">
                        {t("site.missingText", { kind: t(`roles.${kind}`) })}
                      </p>
                      <SharedInviteForm
                        siteId={siteRow.id}
                        kind={kind}
                        labels={{ form: t(`roles.${kind}`), email: t("site.email"), submit: t("site.invite") }}
                      />
                    </>
                  ) : (
                    <p className="text-sm">
                      <Link
                        href={`${CLIENT_ACCOUNTS_PATH}/${row.user_id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {user?.display_name ?? row.user_id}
                      </Link>
                      {email && <span className="ml-2 text-muted-foreground">{email.email}</span>}
                    </p>
                  )}
                </section>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </AppPage>
  );
}
