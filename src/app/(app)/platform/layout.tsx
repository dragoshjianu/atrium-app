import { notFound } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";

// The /platform area is for platform admins (docs/app.md, L2): notFound() for any other actor. Interface
// only; RLS decides what each query returns.
export default async function PlatformLayout({ children }: LayoutProps<"/platform">) {
  const { actor } = await getCurrent();
  if (actor.kind !== "platform_admin") {
    notFound();
  }
  return children;
}
