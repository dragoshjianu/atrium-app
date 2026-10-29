import "server-only";

import { deleteAuthAccount, inviteAccount } from "@/lib/supabase/admin";
import { E, inviteErrorKey, sqlstateKey, type ErrorKey } from "@/lib/validation/errors";

type RowsResult = { error: { code: string } | null };

// The invitation after zod and the canInvite pre-check (docs/app.md, L5, M1): the email with the secret
// key, then the account rows with the caller's JWT; on an error the new auth account is deleted. An
// account GoTrue did not create in this call is left as it is and gets the generic message.
export async function inviteAndCreate(
  email: string,
  writeRows: (userId: string) => PromiseLike<RowsResult>,
): Promise<{ ok: true; userId: string } | { ok: false; key: ErrorKey }> {
  const invited = await inviteAccount(email);
  if (!invited.ok) {
    return { ok: false, key: inviteErrorKey(invited.code) };
  }
  if (!invited.created) {
    return { ok: false, key: E.cannotInvite };
  }
  const { error } = await writeRows(invited.userId);
  if (error !== null) {
    await deleteAuthAccount(invited.userId);
    return { ok: false, key: sqlstateKey(error.code) };
  }
  return { ok: true, userId: invited.userId };
}
