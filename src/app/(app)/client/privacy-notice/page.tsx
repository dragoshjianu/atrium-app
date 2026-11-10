import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_PRIVACY_NOTICE_PATH } from "@/lib/auth/nav";
import { pickKey } from "@/lib/validation/fields";

import { NoticeForm } from "./notice-form";

const DATE_TIME = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

// The privacy notice of the client (docs/app.md, J1, J3, K9): the current version with its number, date and author,
// a new version through a confirmation, and the list of the versions, each readable with `?version=n`. Dates in UTC,
// as on the other pages of the client.
export default async function PrivacyNoticePage({ searchParams }: PageProps<"/client/privacy-notice">) {
  const params = await searchParams;
  const { supabase } = await getCurrent();
  const t = await getTranslations("privacyNotice");
  const { data, error } = await supabase
    .from("visitor_privacy_notices")
    .select("version, body, created_at, author:users!visitor_privacy_notices_created_by_client_id_fkey(display_name)")
    .order("version", { ascending: false });
  if (error !== null) throw new Error(`notices query failed: ${error.code}`);
  const current = data[0] ?? null;
  const asked = typeof params.version === "string" && /^[1-9][0-9]{0,8}$/.test(params.version) ? Number(params.version) : null;
  const shown = (asked === null ? current : data.find((n) => n.version === asked)) ?? current;
  const done = pickKey(params.done, ["published"] as const);
  const next = (current?.version ?? 0) + 1;

  return (
    <AppPage crumbs={[{ label: t("title") }]} title={t("title")}>
      {done !== null && (
        <Alert>
          <AlertDescription>{t("published", { version: current?.version ?? 1 })}</AlertDescription>
        </Alert>
      )}
      <p className="max-w-3xl text-sm text-muted-foreground">{t("intro")}</p>
      {shown === null ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyText")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Card role="region" aria-label={t("versionTitle", { version: shown.version })}>
          <CardHeader>
            <CardTitle>
              {t(shown.version === current?.version ? "currentTitle" : "versionTitle", { version: shown.version })}
            </CardTitle>
            <CardDescription>
              {t("publishedBy", { date: DATE_TIME.format(new Date(shown.created_at)), name: shown.author?.display_name ?? "" })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-h-[50vh] overflow-y-auto text-sm whitespace-pre-wrap" tabIndex={0}>
              {shown.body}
            </div>
          </CardContent>
        </Card>
      )}
      <section aria-label={t("newTitle")} className="flex max-w-3xl flex-col gap-4">
        <h2 className="font-heading text-lg font-semibold">{t("newTitle")}</h2>
        <NoticeForm
          current={current?.body ?? ""}
          labels={{
            body: t("body"),
            publish: t("publish", { version: next }),
            title: t("confirmTitle", { version: next }),
            text: t("confirmText"),
            confirm: t("confirm"),
            cancel: t("cancel"),
          }}
        />
      </section>
      {data.length > 0 && (
        <section aria-label={t("versions")} className="flex flex-col gap-4">
          <h2 className="font-heading text-lg font-semibold">{t("versions")}</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("column.version")}</TableHead>
                <TableHead>{t("column.published")}</TableHead>
                <TableHead>{t("column.author")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((n) => (
                <TableRow key={n.version}>
                  <TableCell>
                    <Link
                      href={`${CLIENT_PRIVACY_NOTICE_PATH}?version=${n.version}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {t("versionLink", { version: n.version })}
                    </Link>
                  </TableCell>
                  <TableCell>{DATE_TIME.format(new Date(n.created_at))}</TableCell>
                  <TableCell>{n.author?.display_name}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}
    </AppPage>
  );
}
