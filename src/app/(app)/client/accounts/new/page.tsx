import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { NO_SITE } from "@/lib/validation/accounts";

import { NewAccountForm } from "./new-account-form";

// A new individual account, as a page of its own (docs/app.md, E1, E2, G2, L2). The sites of the client are read
// under RLS for the select; the first choice is "no site", which only a client-admin may keep (N2).
export default async function NewAccountPage() {
  const { supabase } = await getCurrent();
  const { data, error } = await supabase.from("sites").select("id, name").order("name").order("id");
  if (error !== null) {
    throw new Error(`sites query failed: ${error.code}`);
  }
  const t = await getTranslations("client");
  const tc = await getTranslations("common");
  const sites = [
    { value: NO_SITE, label: t("newAccount.noSite") },
    ...data.map((site) => ({ value: site.id, label: site.name })),
  ];
  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("accounts.title"), href: CLIENT_ACCOUNTS_PATH },
        { label: t("newAccount.title") },
      ]}
      title={t("newAccount.title")}
    >
      <p className="max-w-md text-sm text-muted-foreground">{t("newAccount.intro")}</p>
      <NewAccountForm
        sites={sites}
        labels={{
          displayName: t("newAccount.displayName"),
          email: t("newAccount.email"),
          clientAdmin: t("newAccount.clientAdmin"),
          clientAdminText: t("newAccount.clientAdminText"),
          site: t("newAccount.site"),
          roles: t("newAccount.roles"),
          responsible: t("roles.responsible"),
          host: t("roles.host"),
          hse: t("roles.hse"),
          submit: t("newAccount.submit"),
          cancel: tc("cancel"),
        }}
      />
    </AppPage>
  );
}
