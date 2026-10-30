import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { SiteSettingsPanel } from "@/components/site-settings-panel";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_SITES_PATH } from "@/lib/auth/nav";
import { loadSiteSettings } from "@/lib/settings/site-settings";
import { pickKey, rowId } from "@/lib/validation/fields";

import { saveClientSiteOverridesAction } from "./actions";

const DONE = ["updated", "cleared"] as const;

// The overrides of a site of the client, for a client-admin (docs/app.md, U1, U2, U8, U9).
export default async function ClientSiteSettingsPage({
  params,
  searchParams,
}: PageProps<"/client/sites/[siteId]/settings">) {
  const { siteId } = await params;
  if (!rowId.safeParse(siteId).success) {
    notFound();
  }
  const done = pickKey((await searchParams).done, DONE);
  const { supabase } = await getCurrent();
  const settings = await loadSiteSettings(supabase, siteId);
  if (settings === null) {
    notFound();
  }
  const t = await getTranslations("client");

  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("sites.title"), href: CLIENT_SITES_PATH },
        { label: settings.site.name, href: `${CLIENT_SITES_PATH}/${siteId}` },
        { label: t("siteSettings.crumb") },
      ]}
      title={t("siteSettings.title", { site: settings.site.name })}
    >
      <SiteSettingsPanel
        settings={settings}
        action={saveClientSiteOverridesAction.bind(null, siteId)}
        done={done}
      />
    </AppPage>
  );
}
