"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

// Email and password sign-in (docs/app.md, B1a). No sign-up and no password reset here.
// One generic error, so the page never tells whether an email has an account.
export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (email === "" || password === "") {
    redirect("/sign-in?error=missing");
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error !== null) {
    redirect("/sign-in?error=failed");
  }
  redirect("/");
}
