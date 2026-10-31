import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { DeleteDialog } from "@/components/delete-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrent } from "@/lib/auth/current";
import { PLATFORM_CLIENTS_PATH } from "@/lib/auth/nav";
import {
  featureState,
  moduleState,
  type FeatureActivationRow,
  type ModuleStateRow,
  type SwitchState,
} from "@/lib/modules/states";
import { pickKey } from "@/lib/validation/fields";
import { SWITCH_DONE } from "@/lib/validation/modules";

import { setFeatureActiveAction, setModuleActiveAction } from "./actions";
import { InviteClientAdminForm, RenameClientForm } from "./client-forms";
import { SwitchForm } from "./switch-form";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A client, for a platform admin: its rename and the invitation of a client-admin (docs/app.md, L2), then "Modules and
// features" (W8 to W11): the seven modules from client_module_states, Visitors always active, and the features with
// toggle_level platform. No accounts are listed: a platform admin reads users only with a support session (unit 8).
export default async function ClientPage({ params, searchParams }: PageProps<"/platform/clients/[clientId]">) {
  const { clientId } = await params;
  if (!UUID.test(clientId)) {
    notFound();
  }
  const done = pickKey((await searchParams).done, SWITCH_DONE);
  const { supabase } = await getCurrent();
  const { data: client, error } = await supabase
    .from("clients")
    .select("id, name")
    .eq("id", clientId)
    .maybeSingle();
  if (error !== null) {
    throw new Error(`client query failed: ${error.code}`);
  }
  if (client === null) {
    notFound();
  }
  const [states, features, activations] = await Promise.all([
    supabase.rpc("client_module_states", { p_client_id: client.id }),
    supabase.from("features").select("code, label, module_code").eq("toggle_level", "platform").order("label").order("code"),
    supabase
      .from("feature_activations")
      .select("feature_code, is_active, activated_at, deactivated_at")
      .eq("client_id", client.id)
      .is("site_id", null),
  ]);
  if (states.error !== null) {
    throw new Error(`module states query failed: ${states.error.code}`);
  }
  if (features.error !== null) {
    throw new Error(`features query failed: ${features.error.code}`);
  }
  if (activations.error !== null) {
    throw new Error(`feature activations query failed: ${activations.error.code}`);
  }
  const modules: ModuleStateRow[] = states.data;
  const moduleLabels = new Map(modules.map((m) => [m.module_code, m.label]));
  const featureRows: FeatureActivationRow[] = activations.data;
  const byFeature = new Map(featureRows.map((a) => [a.feature_code, a]));

  const t = await getTranslations("platform");
  const tc = await getTranslations("common");
  const switchModule = (code: string, active: boolean) => setModuleActiveAction.bind(null, client.id, code, active);
  const switchFeature = (code: string, active: boolean) => setFeatureActiveAction.bind(null, client.id, code, active);
  const deactivateLabels = (label: string) => ({
    open: t("modules.deactivate"),
    title: t("modules.deactivateTitle", { module: label }),
    text: t("modules.deactivateText", { module: label }),
    confirm: t("modules.deactivate"),
    cancel: tc("cancel"),
  });
  // W10: Active since <time>; Inactive since <time>, with the deadline of a module whose data waits for the purge;
  // Inactive with no time for a module or a feature never activated.
  const stateCell = (state: SwitchState) => {
    if (state.kind === "always") {
      return <Badge variant="secondary">{t("modules.always")}</Badge>;
    }
    if (state.kind === "never") {
      return <Badge variant="outline">{t("modules.inactive")}</Badge>;
    }
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {state.kind === "active" ? (
          <Badge>{t("modules.active")}</Badge>
        ) : (
          <Badge variant="outline">{t("modules.inactive")}</Badge>
        )}
        <span className="text-muted-foreground">{t("modules.since", { time: state.since })}</span>
        {state.kind === "inactive" && state.deadline !== null && (
          <span className="text-muted-foreground">{t("modules.deletedAfter", { deadline: state.deadline })}</span>
        )}
      </span>
    );
  };

  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("clients.title"), href: PLATFORM_CLIENTS_PATH },
        { label: client.name },
      ]}
      title={client.name}
    >
      {done !== null && (
        <Alert className="max-w-4xl">
          <AlertDescription>{t(`modules.done.${done}`)}</AlertDescription>
        </Alert>
      )}
      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("client.renameTitle")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <RenameClientForm
              clientId={client.id}
              name={client.name}
              labels={{ name: t("newClient.name"), submit: t("client.rename") }}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("client.inviteTitle")}</h2>
            </CardTitle>
            <CardDescription>{t("client.inviteText")}</CardDescription>
          </CardHeader>
          <CardContent>
            <InviteClientAdminForm
              clientId={client.id}
              labels={{
                displayName: t("client.displayName"),
                email: t("client.email"),
                submit: t("client.invite"),
              }}
            />
          </CardContent>
        </Card>
      </div>
      <section aria-labelledby="modules-title" className="grid max-w-4xl gap-6">
        <div className="grid gap-1">
          <h2 id="modules-title" className="font-heading text-xl font-semibold">
            {t("modules.title")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("modules.intro")}</p>
        </div>
        <div className="grid gap-2">
          <h3 className="font-heading font-semibold">{t("modules.modulesTitle")}</h3>
          <Table aria-label={t("modules.modulesTitle")}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("modules.module")}</TableHead>
                <TableHead>{t("modules.state")}</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">{t("modules.action")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {modules.map((row) => {
                const state = moduleState(row);
                return (
                  <TableRow key={row.module_code}>
                    <TableCell className="font-medium">{row.label}</TableCell>
                    <TableCell className="whitespace-normal">{stateCell(state)}</TableCell>
                    <TableCell className="text-right">
                      {state.kind === "active" ? (
                        <DeleteDialog action={switchModule(row.module_code, false)} labels={deactivateLabels(row.label)} />
                      ) : state.kind === "always" ? null : (
                        <SwitchForm action={switchModule(row.module_code, true)} label={t("modules.activate")} />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <div className="grid gap-2">
          <h3 className="font-heading font-semibold">{t("modules.featuresTitle")}</h3>
          <p className="text-sm text-muted-foreground">{t("modules.featuresIntro")}</p>
          {features.data.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>{t("modules.emptyTitle")}</EmptyTitle>
                <EmptyDescription>{t("modules.emptyText")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table aria-label={t("modules.featuresTitle")}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("modules.feature")}</TableHead>
                  <TableHead>{t("modules.module")}</TableHead>
                  <TableHead>{t("modules.state")}</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">{t("modules.action")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {features.data.map((feature) => {
                  const state = featureState(byFeature.get(feature.code));
                  const active = state.kind === "active";
                  return (
                    <TableRow key={feature.code}>
                      <TableCell className="font-medium">{feature.label}</TableCell>
                      <TableCell>
                        {feature.module_code === null
                          ? t("modules.core")
                          : (moduleLabels.get(feature.module_code) ?? feature.module_code)}
                      </TableCell>
                      <TableCell className="whitespace-normal">{stateCell(state)}</TableCell>
                      <TableCell className="text-right">
                        <SwitchForm
                          action={switchFeature(feature.code, !active)}
                          label={t(active ? "modules.deactivate" : "modules.activate")}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </section>
    </AppPage>
  );
}
