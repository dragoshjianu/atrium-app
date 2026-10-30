"use server";

import { redirect } from "next/navigation";

import { getCurrent } from "@/lib/auth/current";
import { SITE_SETTINGS_PATH } from "@/lib/auth/nav";
import { saveSiteOverrides } from "@/lib/settings/site-settings";
import { E } from "@/lib/validation/errors";
import { formValues, type FormState } from "@/lib/validation/fields";
import { SETTINGS_FIELDS } from "@/lib/validation/settings";
import { failedForm } from "@/lib/validation/translate";

// The overrides of the site-responsible's own site, taken from the actor (docs/app.md, T1, U1, U8).
export async function saveOwnSiteOverridesAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const { supabase, actor } = await getCurrent();
  if (actor.kind !== "individual" || actor.site === null) {
    return failedForm(formValues(formData, SETTINGS_FIELDS), {}, E.notFound);
  }
  const result = await saveSiteOverrides(supabase, actor.site.siteId, formData);
  if (!result.ok) {
    return failedForm(result.values, result.fieldKeys, result.key);
  }
  redirect(`${SITE_SETTINGS_PATH}?done=${result.done}`);
}
