import { getTranslations } from "next-intl/server";

import { SettingsForm, type SettingField } from "@/components/settings-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formTime, ineffectiveRetentions, SETTING_COLUMNS, type ClientSettings } from "@/lib/settings/overrides";
import type { SiteSettings } from "@/lib/settings/site-settings";
import type { FormState } from "@/lib/validation/fields";
import { WAIT_MINUTES_MAX, WAIT_MINUTES_MIN } from "@/lib/validation/limits";
import { FIELD_OF } from "@/lib/validation/settings";

const TIMES: ReadonlySet<string> = new Set(["auto_checkout_time", "working_hours_start", "working_hours_end"]);

function shown(column: keyof ClientSettings, value: string | number | null): string {
  if (value === null) return "";
  return TIMES.has(column) ? formTime(String(value)) : String(value);
}

// The overrides of one site (docs/app.md, U8, U9), for a client-admin and for the site-responsible: the values in
// force, with the client value, the override and the effective value read through visitor_site_effective_settings;
// a retention override above the client value is flagged; then the form, where an empty field uses the client value.
export async function SiteSettingsPanel({
  settings,
  action,
  done,
}: {
  settings: SiteSettings;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  done: "updated" | "cleared" | null;
}) {
  const t = await getTranslations("settings");
  const { client, overrides, effective } = settings;
  const ineffective: ReadonlySet<string> = new Set(ineffectiveRetentions(client, overrides));
  const labels = Object.fromEntries(
    SETTING_COLUMNS.map((column) => [FIELD_OF[column], t(`fields.${FIELD_OF[column]}`)]),
  ) as Record<SettingField, string>;
  const values = Object.fromEntries(
    SETTING_COLUMNS.map((column) => [FIELD_OF[column], shown(column, overrides?.[column] ?? null)]),
  ) as Record<SettingField, string>;
  const descriptions = Object.fromEntries(
    SETTING_COLUMNS.map((column) => {
      const value = shown(column, client[column]);
      const key = column.endsWith("retention_months") ? "clientRetention" : "clientValue";
      return [FIELD_OF[column], t(key, { value })];
    }),
  ) as Record<SettingField, string>;

  return (
    <>
      {done !== null && (
        <Alert>
          <AlertDescription>{t(`done.${done}`)}</AlertDescription>
        </Alert>
      )}
      <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("summaryTitle")}</h2>
            </CardTitle>
            <CardDescription>{t("summaryText")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Table aria-label={t("summaryTitle")}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("setting")}</TableHead>
                  <TableHead>{t("client")}</TableHead>
                  <TableHead>{t("site")}</TableHead>
                  <TableHead>{t("effective")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SETTING_COLUMNS.map((column) => (
                  <TableRow key={column}>
                    <TableCell className="whitespace-normal">{labels[FIELD_OF[column]]}</TableCell>
                    <TableCell>{shown(column, client[column])}</TableCell>
                    <TableCell className="whitespace-normal">
                      {overrides?.[column] == null ? (
                        <span className="text-muted-foreground">{t("none")}</span>
                      ) : (
                        <span className="flex flex-wrap items-center gap-2">
                          {shown(column, overrides[column])}
                          {ineffective.has(column) && <Badge variant="destructive">{t("noEffect")}</Badge>}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">{shown(column, effective[column])}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("overridesTitle")}</h2>
            </CardTitle>
            <CardDescription>
              {t("overridesText", { min: WAIT_MINUTES_MIN, max: WAIT_MINUTES_MAX })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SettingsForm
              key={JSON.stringify(values)}
              action={action}
              required={false}
              values={values}
              labels={labels}
              descriptions={descriptions}
              submit={t("save")}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
