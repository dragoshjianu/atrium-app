import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { CLIENT_SITES_PATH } from "@/lib/auth/nav";

import { NewSiteForm } from "./new-site-form";

// A new site with its reception and security accounts, as a page of its own (docs/app.md, E8, G2, L2).
export default async function NewSitePage() {
  const t = await getTranslations("client");
  const tc = await getTranslations("common");
  return (
    <AppPage
      crumbs={[{ label: t("area") }, { label: t("sites.title"), href: CLIENT_SITES_PATH }, { label: t("newSite.title") }]}
      title={t("newSite.title")}
    >
      <p className="max-w-md text-sm text-muted-foreground">{t("newSite.intro")}</p>
      <NewSiteForm
        labels={{
          name: t("newSite.name"),
          address: t("newSite.address"),
          timeZone: t("newSite.timeZone"),
          timeZonePlaceholder: t("newSite.timeZonePlaceholder"),
          timeZoneEmpty: t("newSite.timeZoneEmpty"),
          receptionEmail: t("newSite.receptionEmail"),
          securityEmail: t("newSite.securityEmail"),
          submit: t("newSite.submit"),
          cancel: tc("cancel"),
        }}
      />
    </AppPage>
  );
}
