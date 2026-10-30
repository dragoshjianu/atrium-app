import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";

import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getCurrent } from "@/lib/auth/current";
import { isSiteResponsible, navFor } from "@/lib/auth/nav";

// The protected area checks the claims again, independently of the proxy (docs/app.md, B1c), resolves the
// actor and renders the shell (G1, L8). The navigation is interface only; RLS decides.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { supabase, claims, actor } = await getCurrent();
  const t = await getTranslations("shell");
  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  let context = t("context.none");
  if (actor.kind === "platform_admin") {
    context = t("context.platform");
  } else if (actor.kind === "individual" && isSiteResponsible(actor) && actor.site !== null) {
    const { data } = await supabase.from("sites").select("name").eq("id", actor.site.siteId).maybeSingle();
    context = data === null ? t("context.none") : `${t("context.site")}: ${data.name}`;
  } else if (actor.kind === "individual" || actor.kind === "shared") {
    const { data } = await supabase.from("clients").select("name").eq("id", actor.clientId).maybeSingle();
    context = data === null ? t("context.none") : `${t("context.client")}: ${data.name}`;
  }
  const email = claims.email ?? "";
  const name = actor.kind === "individual" || actor.kind === "shared" ? actor.displayName : email;

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={defaultOpen}>
        <AppSidebar
          labels={{
            brand: t("brand"),
            context,
            nav: t("nav.label"),
            account: t("account"),
            signOut: t("signOut"),
          }}
          items={navFor(actor).map((item) => ({ ...item, text: t(`nav.${item.label}`) }))}
          user={{ name, email }}
        />
        <SidebarInset>{children}</SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
