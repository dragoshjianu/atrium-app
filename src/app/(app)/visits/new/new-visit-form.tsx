"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/validation/fields";
import { PARTICIPANTS_MAX } from "@/lib/validation/limits";

import { ParticipantList, type ParticipantLabels } from "../participant-list";
import { VisitFields, type TypeOption, type VisitFieldLabels, type VisitValues } from "../visit-fields";

// A new visit with its participants (docs/app.md, Y10): one submit, one create_visit (Y5).
export function NewVisitForm({
  action,
  labels,
  participantLabels,
  hosts,
  fixedHost,
  types,
  defaults,
  minDate,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  labels: VisitFieldLabels & { participants: string; submit: string };
  participantLabels: ParticipantLabels;
  hosts: { value: string; label: string }[] | null;
  fixedHost: { value: string; label: string; text: string } | null;
  types: TypeOption[];
  defaults: VisitValues;
  minDate: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const values = { ...defaults, ...(state?.values ?? {}) } as VisitValues;
  return (
    <form action={formAction} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <VisitFields
          labels={labels}
          hosts={hosts}
          fixedHost={fixedHost}
          types={types}
          values={values}
          errors={state?.errors}
          minDate={minDate}
        />
        <FieldSet>
          <FieldLegend>{labels.participants}</FieldLegend>
          <ParticipantList max={PARTICIPANTS_MAX} labels={participantLabels} errors={state?.errors} />
        </FieldSet>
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
