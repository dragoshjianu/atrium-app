"use server";

import { redirect } from "next/navigation";

import { HOME_PATH, isEmailLinkSession, SIGN_IN_PATH } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";
import { passwordErrorKey } from "@/lib/validation/errors";
import { fieldErrors, type FormState } from "@/lib/validation/fields";
import { setPasswordSchema } from "@/lib/validation/password";
import { failedForm } from "@/lib/validation/translate";

// Sets the password of an account that opened its invitation link (docs/app.md, E4, L6). Only a session
// opened by an email link (amr otp) may; the password values never come back to the form.
export async function setPassword(_previous: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    redirect(SIGN_IN_PATH);
  }
  if (!isEmailLinkSession(data.claims.amr)) {
    redirect(HOME_PATH);
  }
  const parsed = setPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    return failedForm({}, fieldErrors(parsed.error));
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error !== null) {
    return failedForm({}, {}, passwordErrorKey(error.code));
  }
  redirect(HOME_PATH);
}
