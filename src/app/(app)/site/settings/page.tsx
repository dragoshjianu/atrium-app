import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { SiteSettingsPanel } from "@/components/site-settings-panel";
import { getCurrent } from "@/lib/auth/current";
import { loadSiteSettings } from "@/lib/settings/site-settings";
import { pickKey } from "@/lib/validation/fields";

import { saveOwnSiteOverridesAction } from "./actions";

const DONE = ["updated", "cleared"] as const;

// The overrides of the site-responsible's own site (docs/app.md, T1, U1, U8, U9); the site comes from the actor.
export default async function SiteSettingsPage({ searchParams }: PageProps<"/site/settings">) {
  const done = pickKey((await searchParams).done, DONE);
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual" || actor.site === null) {
    notFound();
  }
  const settings = await loadSiteSettings(supabase, actor.site.siteId);
  if (settings === null) {
    notFound();
  }
  const t = await getTranslations("site");

  return (
    <AppPage crumbs={[{ label: t("area") }, { label: t("settings.title") }]} title={t("settings.title")}>
      <SiteSettingsPanel settings={settings} action={saveOwnSiteOverridesAction} done={done} />
    </AppPage>
  );
}
