import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HOME_PATH, isEmailLinkSession, SIGN_IN_PATH } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

import { SetPasswordForm } from "./set-password-form";

// Opens only for a session that an invitation link opened (docs/app.md, L6); it is not a page to change
// a password (open question 2).
export default async function SetPasswordPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    redirect(SIGN_IN_PATH);
  }
  if (!isEmailLinkSession(data.claims.amr)) {
    redirect(HOME_PATH);
  }
  const t = await getTranslations("setPassword");
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="font-heading text-xl font-semibold">{t("title")}</h1>
          </CardTitle>
          <CardDescription>{t("intro", { email: data.claims.email ?? "" })}</CardDescription>
        </CardHeader>
        <CardContent>
          <SetPasswordForm
            labels={{ password: t("password"), confirm: t("confirm"), submit: t("submit") }}
          />
        </CardContent>
      </Card>
    </main>
  );
}
