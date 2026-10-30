import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CLIENT_REFUSAL_REASONS_PATH } from "@/lib/auth/nav";

import { NewReasonForm } from "./new-reason-form";

// A new refusal reason of the client (docs/app.md, E1, U3, G2).
export default async function NewReasonPage() {
  const t = await getTranslations("client");
  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("reasons.title"), href: CLIENT_REFUSAL_REASONS_PATH },
        { label: t("newReason.title") },
      ]}
      title={t("newReason.title")}
    >
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>
            <h2>{t("newReason.title")}</h2>
          </CardTitle>
          <CardDescription>{t("newReason.intro")}</CardDescription>
        </CardHeader>
        <CardContent>
          <NewReasonForm
            labels={{
              code: t("catalog.code"),
              codeText: t("catalog.codeText"),
              label: t("catalog.label"),
              submit: t("newReason.submit"),
            }}
          />
        </CardContent>
      </Card>
    </AppPage>
  );
}
