import { notFound } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { isClientAdmin } from "@/lib/auth/nav";

// The /client area is for client-admins (docs/app.md, L2): notFound() for any other actor. Interface only;
// RLS decides what each query returns.
export default async function ClientLayout({ children }: LayoutProps<"/client">) {
  const { actor } = await getCurrent();
  if (!isClientAdmin(actor)) {
    notFound();
  }
  return children;
}
