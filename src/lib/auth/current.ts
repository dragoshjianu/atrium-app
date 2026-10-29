import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import { getActor } from "./get-actor";
import { SIGN_IN_PATH } from "./redirect";

// The signed-in account of this request: claims from getClaims() (B1c) and the actor (B1d), read once per
// request through React cache() (docs/app.md, L8). Without a session it redirects to /sign-in.
export const getCurrent = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    redirect(SIGN_IN_PATH);
  }
  const actor = await getActor(supabase, data.claims.sub);
  return { supabase, claims: data.claims, actor };
});
