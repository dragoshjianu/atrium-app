import { notFound } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { canUseArrivals } from "@/lib/auth/nav";

// The board of the day (docs/app.md, J8): reception, and site-responsibles who are not client-admins. Interface
// only: RLS gives each desk its scope, and the database decides every action.
export default async function ArrivalsLayout({ children }: LayoutProps<"/arrivals">) {
  const { actor } = await getCurrent();
  if (!canUseArrivals(actor)) {
    notFound();
  }
  return children;
}
