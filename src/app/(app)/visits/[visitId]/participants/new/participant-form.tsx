"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/validation/fields";

import { ParticipantList, type ParticipantLabels } from "../../../participant-list";

// One participant added to a visit through add_visit_participant (docs/app.md, Y5, X4).
export function ParticipantForm({
  action,
  labels,
  participantLabels,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  labels: { submit: string; requires: string | null };
  participantLabels: ParticipantLabels;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        {labels.requires !== null && <FieldDescription>{labels.requires}</FieldDescription>}
        <ParticipantList max={1} labels={participantLabels} errors={state?.errors} />
        <div>
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            {labels.submit}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
