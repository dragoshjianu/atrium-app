import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrent } from "@/lib/auth/current";
import { PLATFORM_CLIENTS_PATH } from "@/lib/auth/nav";

import { InviteClientAdminForm, RenameClientForm } from "./client-forms";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A client, for a platform admin: its rename and the invitation of a client-admin (docs/app.md, L2). No
// accounts are listed: a platform admin reads users only with a support session (unit 8).
export default async function ClientPage({ params }: PageProps<"/platform/clients/[clientId]">) {
  const { clientId } = await params;
  if (!UUID.test(clientId)) {
    notFound();
  }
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
  const t = await getTranslations("platform");
  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("clients.title"), href: PLATFORM_CLIENTS_PATH },
        { label: client.name },
      ]}
      title={client.name}
    >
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
    </AppPage>
  );
}
