import { notFound } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { canScheduleVisits } from "@/lib/auth/nav";

// The /visits area of the three groups that schedule visits (docs/app.md, Y4, X13): client-admins, site-responsibles
// and hosts. Interface only: RLS gives each actor its scope.
export default async function VisitsLayout({ children }: LayoutProps<"/visits">) {
  const { actor } = await getCurrent();
  if (!canScheduleVisits(actor)) {
    notFound();
  }
  return children;
}
