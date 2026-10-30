import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CLIENT_VISIT_TYPES_PATH } from "@/lib/auth/nav";
import { REQUIREMENT_FIELDS, ZONES } from "@/lib/validation/catalogs";

import { NewVisitTypeForm } from "./new-visit-type-form";

// A new visit type of the client (docs/app.md, E1, U3, U4, G2).
export default async function NewVisitTypePage() {
  const t = await getTranslations("client");
  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("visitTypes.title"), href: CLIENT_VISIT_TYPES_PATH },
        { label: t("newVisitType.title") },
      ]}
      title={t("newVisitType.title")}
    >
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>
            <h2>{t("newVisitType.title")}</h2>
          </CardTitle>
          <CardDescription>{t("newVisitType.intro")}</CardDescription>
        </CardHeader>
        <CardContent>
          <NewVisitTypeForm
            labels={{
              code: t("catalog.code"),
              codeText: t("catalog.codeText"),
              label: t("catalog.label"),
              zone: t("visitTypes.zone"),
              zonePlaceholder: t("newVisitType.zonePlaceholder"),
              requirements: t("visitTypes.requirements"),
              submit: t("newVisitType.submit"),
            }}
            zones={ZONES.map((zone) => ({ value: zone, label: t(`zones.${zone}`) }))}
            requirements={REQUIREMENT_FIELDS.map((name) => ({ name, label: t(`requirements.${name}`) }))}
          />
        </CardContent>
      </Card>
    </AppPage>
  );
}
