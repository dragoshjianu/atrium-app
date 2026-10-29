"use server";

import { redirect } from "next/navigation";

import { inviteAndCreate } from "@/lib/accounts/invite";
import { canInvite } from "@/lib/auth/can-invite";
import { getCurrent } from "@/lib/auth/current";
import { PLATFORM_CLIENTS_PATH } from "@/lib/auth/nav";
import { NEW_CLIENT_FIELDS, newClientSchema } from "@/lib/validation/clients";
import { E } from "@/lib/validation/errors";
import { fieldErrors, formValues, type FormState } from "@/lib/validation/fields";
import { failedForm } from "@/lib/validation/translate";

// A client with its first client-admin (docs/app.md, E1, E3, E7, L5, M1): zod, the pre-check, the invitation,
// then create_client with the platform admin's JWT; on an error the new auth account is deleted.
export async function createClientAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, NEW_CLIENT_FIELDS);
  const parsed = newClientSchema.safeParse(values);
  if (!parsed.success) {
    return failedForm(values, fieldErrors(parsed.error));
  }
  const { supabase, actor } = await getCurrent();
  const target = { clientId: null, accountType: "individual", isClientAdmin: true, siteId: null, isResponsible: false } as const;
  if (!canInvite(actor, target)) {
    return failedForm(values, {}, E.forbidden);
  }
  const { name, adminDisplayName, adminEmail } = parsed.data;
  const result = await inviteAndCreate(adminEmail, (userId) =>
    supabase.rpc("create_client", {
      p_name: name,
      p_admin_user_id: userId,
      p_admin_display_name: adminDisplayName,
    }),
  );
  if (!result.ok) {
    return failedForm(values, {}, result.key);
  }
  redirect(`${PLATFORM_CLIENTS_PATH}?done=created`);
}
