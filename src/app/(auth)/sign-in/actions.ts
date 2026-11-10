"use server";

import { redirect } from "next/navigation";

import { safeNext, signInErrorPath } from "@/lib/auth/next";
import { createClient } from "@/lib/supabase/server";

// Email and password sign-in (docs/app.md, B1a). No sign-up and no password reset here.
// One generic error, so the page never tells whether an email has an account. After sign-in the return URL of the
// proxy, checked by safeNext (J13), or the home page.
export async function signIn(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (email === "" || password === "") {
    redirect(signInErrorPath("missing", next));
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error !== null) {
    redirect(signInErrorPath("failed", next));
  }
  redirect(next);
}
