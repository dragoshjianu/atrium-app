import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { getCurrent } from "@/lib/auth/current";
import { VISITS_PATH } from "@/lib/auth/nav";
import { rowId } from "@/lib/validation/fields";
import { siteToday } from "@/lib/validation/visits";
import { canChooseHost, siteChoice } from "@/lib/visits/access";
import { loadHosts, loadOfficeTypes, loadSite, loadSites } from "@/lib/visits/data";

import { participantLabels, visitFieldLabels } from "../labels";
import { createVisitAction } from "./actions";
import { NewVisitForm } from "./new-visit-form";

// A new office visit (docs/app.md, Y4, Y10): a client-admin first chooses the site (`?site=`), the others schedule at
// their own site; the host among the hosts of the site, or the host himself; active office visit types only.
export default async function NewVisitPage({ searchParams }: PageProps<"/visits/new">) {
  const params = await searchParams;
  const { supabase, actor } = await getCurrent();
  const t = await getTranslations("visits");
  const choice = siteChoice(actor);
  if (choice === null || actor.kind !== "individual") {
    notFound();
  }
  const crumbs = [{ label: t("title"), href: VISITS_PATH }, { label: t("newVisit.title") }];

  if (choice === "choose" && params.site === undefined) {
    const sites = await loadSites(supabase);
    return (
      <AppPage crumbs={crumbs} title={t("newVisit.title")}>
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>
              <h2>{t("newVisit.chooseSite")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {sites.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("newVisit.noSites")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {sites.map((site) => (
                  <li key={site.value}>
                    <Link href={`${VISITS_PATH}/new?site=${site.value}`} className="font-medium underline-offset-4 hover:underline">
                      {site.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </AppPage>
    );
  }

  const siteId = choice === "choose" ? params.site : choice;
  if (typeof siteId !== "string" || !rowId.safeParse(siteId).success) {
    notFound();
  }
  const site = await loadSite(supabase, siteId);
  if (site === null) {
    notFound();
  }
  const [hosts, types] = await Promise.all([loadHosts(supabase, siteId), loadOfficeTypes(supabase)]);
  const chooseHost = canChooseHost(actor, siteId, null);
  const today = siteToday(site.time_zone);
  const missing = hosts.length === 0 ? t("newVisit.noHosts") : types.length === 0 ? t("newVisit.noTypes") : null;

  return (
    <AppPage crumbs={[...crumbs, { label: site.name }]} title={`${t("newVisit.title")}: ${site.name}`}>
      {missing !== null ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyDescription>{missing}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle>
              <h2>{t("newVisit.title")}</h2>
            </CardTitle>
            <CardDescription>{t("newVisit.intro")}</CardDescription>
          </CardHeader>
          <CardContent>
            <NewVisitForm
              action={createVisitAction.bind(null, siteId)}
              labels={{ ...(await visitFieldLabels()), participants: t("form.participants"), submit: t("newVisit.submit") }}
              participantLabels={await participantLabels()}
              hosts={chooseHost ? hosts : null}
              fixedHost={chooseHost ? null : { value: actor.userId, label: actor.displayName, text: "" }}
              types={types}
              defaults={{
                hostUserId: chooseHost ? "" : actor.userId,
                visitTypeId: types.length === 1 ? types[0].value : "",
                purpose: "",
                startDate: today,
                endDate: today,
                startTime: "",
                endTime: "",
              }}
              minDate={today}
            />
          </CardContent>
        </Card>
      )}
    </AppPage>
  );
}
