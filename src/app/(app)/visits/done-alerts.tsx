import { getTranslations } from "next-intl/server";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { pickKey } from "@/lib/validation/fields";

const DONE = ["created", "updated", "cancelled", "participantAdded", "participantCancelled"] as const;

// The feedback after a visit form (docs/app.md, G3, X8): `?done=<key>`, and `?mail=<n>` when n emails did not go out
// (Y12, Y13: nothing is sent again).
export async function DoneAlerts({ done, mail }: { done: string | string[] | undefined; mail: string | string[] | undefined }) {
  const key = pickKey(done, DONE);
  const failed = typeof mail === "string" && /^[1-9][0-9]{0,2}$/.test(mail) ? Number(mail) : 0;
  if (key === null) return null;
  const t = await getTranslations("visits");
  return (
    <>
      <Alert>
        <AlertDescription>{t(`done.${key}`)}</AlertDescription>
      </Alert>
      {failed > 0 && (
        <Alert variant="destructive">
          <AlertDescription>{t("mailFailed", { count: failed })}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

// The query of a redirect after a write: done, and the emails that did not go out.
export function doneQuery(done: (typeof DONE)[number], notSent: number): string {
  return notSent > 0 ? `?done=${done}&mail=${notSent}` : `?done=${done}`;
}
