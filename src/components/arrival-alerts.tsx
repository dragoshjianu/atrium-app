import { getTranslations } from "next-intl/server";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { readFeedback } from "@/lib/arrivals/alerts";

type Param = string | string[] | undefined;

// The alerts of the board and of the approvals (docs/app.md, G3, J9, K7): what was done, the end of the wait, an
// email to the host that did not go out (call him), or the error of the action.
export async function ArrivalAlerts({ params }: { params: { done?: Param; until?: Param; mail?: Param; error?: Param } }) {
  const feedback = readFeedback(params);
  const t = await getTranslations();
  return (
    <>
      {feedback.done !== null && (
        <Alert>
          <AlertDescription>
            {feedback.done === "notified" && feedback.until !== null
              ? t("arrivals.done.notifiedUntil", { until: feedback.until })
              : t(`arrivals.done.${feedback.done}`)}
          </AlertDescription>
        </Alert>
      )}
      {feedback.mailFailed && (
        <Alert variant="destructive">
          <AlertDescription>{t("arrivals.mailFailed")}</AlertDescription>
        </Alert>
      )}
      {feedback.error !== null && (
        <Alert variant="destructive">
          <AlertDescription>{t(feedback.error)}</AlertDescription>
        </Alert>
      )}
    </>
  );
}
