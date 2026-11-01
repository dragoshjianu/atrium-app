"use server";

import { getCurrent } from "@/lib/auth/current";
import { emailAddress } from "@/lib/validation/fields";

export type AutofillMatch = { firstName: string; lastName: string; companyName: string | null; phone: string | null };

// The autofill by exact email (docs/app.md, Y7, X4): visitor_autofill with the caller's JWT, which refuses the groups
// outside Y7. The language is not returned: the form has no language field in step 6a (Y10). Any error is no match.
export async function autofillVisitor(email: string): Promise<AutofillMatch | null> {
  const parsed = emailAddress.safeParse(email);
  if (!parsed.success) return null;
  const { supabase } = await getCurrent();
  const { data, error } = await supabase.rpc("visitor_autofill", { p_email: parsed.data });
  if (error !== null || data.length === 0) return null;
  const row = data[0];
  return { firstName: row.first_name, lastName: row.last_name, companyName: row.company_name, phone: row.phone };
}
