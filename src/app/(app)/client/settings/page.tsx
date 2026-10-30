import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { SettingsForm, type SettingField } from "@/components/settings-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrent } from "@/lib/auth/current";
import { formTime, SETTING_COLUMNS, type ClientSettings } from "@/lib/settings/overrides";
import { pickKey } from "@/lib/validation/fields";
import { WAIT_MINUTES_MAX, WAIT_MINUTES_MIN } from "@/lib/validation/limits";
import { FIELD_OF } from "@/lib/validation/settings";

import { updateClientSettingsAction } from "./actions";

const DONE = ["updated"] as const;

// The Visitors settings of the client, read and written with the client-admin's JWT (docs/app.md, E1, U1, U7).
// Each site reads the times in its own time zone; a site can override them, and only shorten the retentions.
export default async function ClientSettingsPage({ searchParams }: PageProps<"/client/settings">) {
  const params = await searchParams;
  const done = pickKey(params.done, DONE);
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual") {
    notFound();
  }
  const { data, error } = await supabase
    .from("visitor_client_settings")
    .select(SETTING_COLUMNS.join(", "))
    .eq("client_id", actor.clientId)
    .maybeSingle<ClientSettings>();
  if (error !== null) {
    throw new Error(`client settings query failed: ${error.code}`);
  }
  if (data === null) {
    notFound();
  }
  const t = await getTranslations("settings");
  const tc = await getTranslations("client");
  const labels = Object.fromEntries(
    SETTING_COLUMNS.map((column) => [FIELD_OF[column], t(`fields.${FIELD_OF[column]}`)]),
  ) as Record<SettingField, string>;
  const values: Record<SettingField, string> = {
    autoCheckoutTime: formTime(data.auto_checkout_time),
    workingHoursStart: formTime(data.working_hours_start),
    workingHoursEnd: formTime(data.working_hours_end),
    hostWaitMinutes: String(data.host_wait_minutes),
    numberRetentionMonths: String(data.number_retention_months),
    retentionMonths: String(data.retention_months),
  };
  const descriptions: Record<SettingField, string> = {
    autoCheckoutTime: t("timeText"),
    workingHoursStart: t("timeText"),
    workingHoursEnd: t("timeText"),
    hostWaitMinutes: t("waitText", { min: WAIT_MINUTES_MIN, max: WAIT_MINUTES_MAX }),
    numberRetentionMonths: t("retentionText"),
    retentionMonths: t("retentionText"),
  };

  return (
    <AppPage crumbs={[{ label: tc("area") }, { label: tc("settings.title") }]} title={tc("settings.title")}>
      {done !== null && (
        <Alert>
          <AlertDescription>{tc(`settings.done.${done}`)}</AlertDescription>
        </Alert>
      )}
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>
            <h2>{tc("settings.formTitle")}</h2>
          </CardTitle>
          <CardDescription>{tc("settings.formText")}</CardDescription>
        </CardHeader>
        <CardContent>
          <SettingsForm
            key={JSON.stringify(values)}
            action={updateClientSettingsAction}
            required
            values={values}
            labels={labels}
            descriptions={descriptions}
            submit={tc("settings.save")}
          />
        </CardContent>
      </Card>
    </AppPage>
  );
}
