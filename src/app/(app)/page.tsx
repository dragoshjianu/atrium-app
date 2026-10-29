import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getCurrent } from "@/lib/auth/current";
import { homeFor } from "@/lib/auth/nav";

// `/` sends an actor to its area (docs/app.md, L2); every other account sees who it is (B1e).
export default async function HomePage() {
  const { actor } = await getCurrent();
  const home = homeFor(actor);
  if (home !== null) {
    redirect(home);
  }
  const t = await getTranslations("app.actor");

  const rows: [string, string][] = [
    [t("userId"), actor.userId],
    [t("kind"), t(`kinds.${actor.kind}`)],
  ];
  if (actor.kind === "individual") {
    rows.push([t("client"), actor.clientId]);
    if (actor.isClientAdmin) rows.push([t("clientAdmin"), "✓"]);
    if (actor.site === null) {
      rows.push([t("site"), t("noSite")]);
    } else {
      const roles = [
        actor.site.isResponsible && t("role.responsible"),
        actor.site.isHost && t("role.host"),
        actor.site.isHse && t("role.hse"),
      ].filter((r): r is string => typeof r === "string");
      rows.push([t("site"), actor.site.siteId], [t("roles"), roles.join(", ")]);
    }
  } else if (actor.kind === "shared") {
    rows.push(
      [t("client"), actor.clientId],
      [t("site"), actor.siteId],
      [t("roles"), t(`role.${actor.sharedKind}`)],
    );
  }

  return (
    <AppPage crumbs={[{ label: t("title") }]} title={t("title")}>
      <section className="flex max-w-2xl flex-col gap-4">
        {actor.kind === "unresolved" && (
          <Alert variant="destructive">
            <AlertDescription>{t("unresolved", { reason: actor.reason })}</AlertDescription>
          </Alert>
        )}
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-mono break-all">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </AppPage>
  );
}
