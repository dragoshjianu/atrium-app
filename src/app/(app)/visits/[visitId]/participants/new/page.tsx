import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrent } from "@/lib/auth/current";
import { VISITS_PATH } from "@/lib/auth/nav";
import { rowId } from "@/lib/validation/fields";
import { accessOf, canEditVisit } from "@/lib/visits/access";
import { loadVisit } from "@/lib/visits/data";
import { dateRange, shortDate } from "@/lib/visits/format";

import { participantLabels } from "../../../labels";
import { addParticipantAction } from "./actions";
import { ParticipantForm } from "./participant-form";

// A participant added later (docs/app.md, Y4, Y5, X3): a 404 for a visit the actor cannot edit, a cancelled visit or
// a gate visit, so that no form leads nowhere.
export default async function NewParticipantPage({ params }: PageProps<"/visits/[visitId]/participants/new">) {
  const { visitId } = await params;
  if (!rowId.safeParse(visitId).success) {
    notFound();
  }
  const { supabase, actor } = await getCurrent();
  const visit = await loadVisit(supabase, visitId);
  if (visit === null || !canEditVisit(actor, accessOf(visit))) {
    notFound();
  }
  const t = await getTranslations("visits");
  const dates = dateRange(visit.start_date, visit.expected_end_date, shortDate, (start, end) =>
    t("dateRange", { start, end }),
  );
  const title = `${visit.type?.label ?? ""}, ${dates}`;
  const type = visit.type;
  const fields =
    type === null
      ? []
      : [
          type.requires_email && t("requirements.email"),
          type.requires_phone && t("requirements.phone"),
          type.requires_company && t("requirements.company"),
          type.requires_vehicle_plate && t("requirements.vehicle_plate"),
        ].filter((f): f is string => typeof f === "string");

  return (
    <AppPage
      crumbs={[
        { label: t("title"), href: VISITS_PATH },
        { label: title, href: `${VISITS_PATH}/${visit.id}` },
        { label: t("newParticipant.title") },
      ]}
      title={t("newParticipant.title")}
    >
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>
            <h2>{title}</h2>
          </CardTitle>
          <CardDescription>{t("newParticipant.intro")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ParticipantForm
            action={addParticipantAction.bind(null, visit.id)}
            labels={{
              submit: t("newParticipant.submit"),
              requires: fields.length === 0 ? null : t("form.requires", { fields: fields.join(", ") }),
            }}
            participantLabels={await participantLabels()}
          />
        </CardContent>
      </Card>
    </AppPage>
  );
}
