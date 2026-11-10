import { notFound } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { canApprove } from "@/lib/auth/nav";

// The approvals of a host (docs/app.md, J12): individual accounts with is_host on their site. Interface only: RLS
// gives the host his own visits, and only he approves or refuses (unit 6).
export default async function ApprovalsLayout({ children }: LayoutProps<"/approvals">) {
  const { actor } = await getCurrent();
  if (!canApprove(actor)) {
    notFound();
  }
  return children;
}
