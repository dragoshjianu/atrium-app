import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";

import { SET_PASSWORD_PATH, SIGN_IN_PATH } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

// The invitation link of the email template (docs/app.md, E4, L6): verifyOtp with the token_hash and the
// type invite opens a session, then /set-password. An expired, used or malformed link gets one generic
// message on /sign-in.
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (tokenHash && type === "invite") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: "invite", token_hash: tokenHash });
    if (error === null) {
      redirect(SET_PASSWORD_PATH);
    }
  }
  redirect(`${SIGN_IN_PATH}?error=link`);
}
