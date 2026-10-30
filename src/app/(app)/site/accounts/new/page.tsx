import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { SITE_ACCOUNTS_PATH } from "@/lib/auth/nav";

import { NewSiteAccountForm } from "./new-account-form";

// A new account of the site-responsible's own site, as a page of its own (docs/app.md, E2, G2, T4): host or HSE,
// never responsible or client-admin (N3). The site is the actor's, not a field.
export default async function NewSiteAccountPage() {
  const t = await getTranslations("site");
  const tc = await getTranslations("client");
  const tm = await getTranslations("common");
  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("accounts.title"), href: SITE_ACCOUNTS_PATH },
        { label: t("newAccount.title") },
      ]}
      title={t("newAccount.title")}
    >
      <p className="max-w-md text-sm text-muted-foreground">{t("newAccount.intro")}</p>
      <NewSiteAccountForm
        labels={{
          displayName: t("newAccount.displayName"),
          email: t("newAccount.email"),
          roles: t("newAccount.roles"),
          host: tc("roles.host"),
          hse: tc("roles.hse"),
          submit: t("newAccount.submit"),
          cancel: tm("cancel"),
        }}
      />
    </AppPage>
  );
}
