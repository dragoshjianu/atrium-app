import { notFound } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { isSiteResponsible } from "@/lib/auth/nav";

// The /site area is for site-responsibles who are not client-admins (docs/app.md, L2, T1, T2): notFound() for
// any other actor. Interface only; RLS decides what each query returns.
export default async function SiteLayout({ children }: LayoutProps<"/site">) {
  const { actor } = await getCurrent();
  if (!isSiteResponsible(actor)) {
    notFound();
  }
  return children;
}
