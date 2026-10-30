import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { DeleteDialog } from "@/components/delete-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrent } from "@/lib/auth/current";
import { CLIENT_VISIT_TYPES_PATH } from "@/lib/auth/nav";
import { REQUIREMENT_FIELDS, REQUIREMENTS } from "@/lib/validation/catalogs";
import { rowId } from "@/lib/validation/fields";

import { deleteVisitTypeAction } from "./actions";
import { VisitTypeForm } from "./visit-type-form";

// A visit type of the client (docs/app.md, E1, U3 to U5): code and zone shown, fixed since insert; the label, the
// required fields and the state edited; the delete behind a confirmation.
export default async function VisitTypePage({ params }: PageProps<"/client/visit-types/[typeId]">) {
  const { typeId } = await params;
  if (!rowId.safeParse(typeId).success) {
    notFound();
  }
  const { supabase } = await getCurrent();
  const { data, error } = await supabase
    .from("visit_types")
    .select(
      "id, code, label, zone, is_active, requires_email, requires_phone, requires_company, requires_vehicle_plate, requires_identity_document",
    )
    .eq("id", typeId)
    .maybeSingle();
  if (error !== null) {
    throw new Error(`visit type query failed: ${error.code}`);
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
        { label: t("visitTypes.title"), href: CLIENT_VISIT_TYPES_PATH },
        { label: data.label },
      ]}
      title={data.label}
      actions={
        <DeleteDialog
          action={deleteVisitTypeAction.bind(null, data.id)}
          labels={{
            open: t("catalog.delete"),
            title: t("visitType.deleteTitle"),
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
        <dt className="text-muted-foreground">{t("visitTypes.zone")}</dt>
        <dd>{t(`zones.${data.zone === "gate" ? "gate" : "office"}`)}</dd>
      </dl>
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>
            <h2>{t("visitType.editTitle")}</h2>
          </CardTitle>
          <CardDescription>{t("visitType.fixedText")}</CardDescription>
        </CardHeader>
        <CardContent>
          <VisitTypeForm
            typeId={data.id}
            values={{ label: data.label, isActive: data.is_active }}
            labels={{
              label: t("catalog.label"),
              active: t("catalog.activeLabel"),
              activeText: t("visitType.activeText"),
              requirements: t("visitTypes.requirements"),
              submit: t("catalog.save"),
            }}
            requirements={REQUIREMENT_FIELDS.map((name) => ({
              name,
              label: t(`requirements.${name}`),
              defaultChecked: data[REQUIREMENTS[name]],
            }))}
          />
        </CardContent>
      </Card>
    </AppPage>
  );
}
