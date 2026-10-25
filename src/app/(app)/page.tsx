import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getActor } from "@/lib/auth/get-actor";
import { createClient } from "@/lib/supabase/server";

// Shows who the signed-in account is (docs/app.md, B1e). Group areas come with the flows.
export default async function HomePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    redirect("/sign-in");
  }
  const actor = await getActor(supabase, data.claims.sub);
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
    <section className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {actor.kind === "unresolved" && (
        <p role="alert" className="text-sm text-destructive">
          {t("unresolved", { reason: actor.reason })}
        </p>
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
  );
}
