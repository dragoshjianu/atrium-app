"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

// Sign-out by POST from the form in the protected layout (docs/app.md, B1a).
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
