import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { DeleteDialog } from "@/components/delete-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_REFUSAL_REASONS_PATH } from "@/lib/auth/nav";
import { rowId } from "@/lib/validation/fields";

import { deleteReasonAction } from "./actions";
import { ReasonForm } from "./reason-form";

// A refusal reason of the client (docs/app.md, E1, U3, U5): the code shown, fixed since insert; the label and the
// state edited; the delete behind a confirmation.
export default async function ReasonPage({ params }: PageProps<"/client/refusal-reasons/[reasonId]">) {
  const { reasonId } = await params;
  if (!rowId.safeParse(reasonId).success) {
    notFound();
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase
    .from("host_refusal_reasons")
    .select("id, code, label, is_active")
    .eq("id", reasonId)
    .maybeSingle();
  if (error !== null) {
    throw new Error(`refusal reason query failed: ${error.code}`);
  }
  if (data === null) {
    notFound();
  }
  const t = await getTranslations("client");
  const tc = await getTranslations("common");

  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("reasons.title"), href: CLIENT_REFUSAL_REASONS_PATH },
        { label: data.label },
      ]}
      title={data.label}
      actions={
        <DeleteDialog
          action={deleteReasonAction.bind(null, data.id)}
          labels={{
            open: t("catalog.delete"),
            title: t("reason.deleteTitle"),
            text: t("catalog.deleteText"),
            confirm: t("catalog.deleteConfirm"),
            cancel: tc("cancel"),
          }}
        />
      }
    >
      <dl className="grid max-w-2xl grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">{t("catalog.code")}</dt>
        <dd className="font-mono">{data.code}</dd>
      </dl>
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>
            <h2>{t("reason.editTitle")}</h2>
          </CardTitle>
          <CardDescription>{t("reason.fixedText")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ReasonForm
            reasonId={data.id}
            values={{ label: data.label, isActive: data.is_active }}
            labels={{
              label: t("catalog.label"),
              active: t("catalog.activeLabel"),
              activeText: t("reason.activeText"),
              submit: t("catalog.save"),
            }}
          />
        </CardContent>
      </Card>
    </AppPage>
  );
}
