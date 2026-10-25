import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { createClient } from "@/lib/supabase/server";

import { signOut } from "./actions";

// The protected area checks the claims again, independently of the proxy (docs/app.md, B1c).
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    redirect("/sign-in");
  }
  const t = await getTranslations("app");
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between bg-foreground px-6 py-3 text-background">
        <span className="font-heading text-lg font-semibold">ATRIUM</span>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-md px-3 py-1 text-sm hover:bg-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("signOut")}
          </button>
        </form>
      </header>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
