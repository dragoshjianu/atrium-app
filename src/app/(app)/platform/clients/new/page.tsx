import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { PLATFORM_CLIENTS_PATH } from "@/lib/auth/nav";

import { NewClientForm } from "./new-client-form";

// A new client with its first client-admin, as a page of its own (docs/app.md, G2, L2).
export default async function NewClientPage() {
  const t = await getTranslations("platform");
  const tc = await getTranslations("common");
  return (
    <AppPage
      crumbs={[
        { label: t("area") },
        { label: t("clients.title"), href: PLATFORM_CLIENTS_PATH },
        { label: t("newClient.title") },
      ]}
      title={t("newClient.title")}
    >
      <p className="max-w-md text-sm text-muted-foreground">{t("newClient.intro")}</p>
      <NewClientForm
        labels={{
          name: t("newClient.name"),
          adminDisplayName: t("newClient.adminDisplayName"),
          adminEmail: t("newClient.adminEmail"),
          submit: t("newClient.submit"),
          cancel: tc("cancel"),
        }}
      />
    </AppPage>
  );
}
