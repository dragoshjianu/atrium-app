"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { CLIENT_SITES_PATH } from "@/lib/auth/nav";
import { saveSiteOverrides } from "@/lib/settings/site-settings";
import { E } from "@/lib/validation/errors";
import { formValues, rowId, type FormState } from "@/lib/validation/fields";
import { SETTINGS_FIELDS } from "@/lib/validation/settings";
import { failedForm } from "@/lib/validation/translate";

// The overrides of a site of the client, for a client-admin (docs/app.md, U2, U8; visitor_site_settings policies).
export async function saveClientSiteOverridesAction(
  siteId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!rowId.safeParse(siteId).success) {
    return failedForm(formValues(formData, SETTINGS_FIELDS), {}, E.notFound);
  }
  const { supabase } = await getCurrent();
  const result = await saveSiteOverrides(supabase, siteId, formData);
  if (!result.ok) {
    return failedForm(result.values, result.fieldKeys, result.key);
  }
  redirect(`${CLIENT_SITES_PATH}/${siteId}/settings?done=${result.done}`);
}
