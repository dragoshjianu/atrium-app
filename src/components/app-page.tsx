import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { PageHeader, type Crumb } from "./page-header";

// A page of the protected area: its header with the breadcrumb, then its title, actions and content
// (docs/app.md, G1, L8). SidebarInset is the page's <main>.
export async function AppPage({
  crumbs,
  title,
  actions,
  children,
}: {
  crumbs: Crumb[];
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const t = await getTranslations("shell");
  return (
    <>
      <PageHeader
        crumbs={crumbs}
        labels={{ breadcrumb: t("breadcrumb"), toggleSidebar: t("toggleSidebar") }}
      />
      <div className="flex flex-1 flex-col gap-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-heading text-2xl font-semibold">{title}</h1>
          {actions}
        </div>
        {children}
      </div>
    </>
  );
}
