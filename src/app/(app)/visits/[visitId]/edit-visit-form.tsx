"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/validation/fields";

import { VisitFields, type TypeOption, type VisitFieldLabels, type VisitValues } from "../visit-fields";

// The edit of a visit (docs/app.md, Y10, X1): the host (fixed for a host, Y10), the type, the purpose, the dates and
// the times, in one update under RLS.
export function EditVisitForm({
  action,
  labels,
  hosts,
  fixedHost,
  types,
  defaults,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  labels: VisitFieldLabels & { submit: string };
  hosts: { value: string; label: string }[] | null;
  fixedHost: { value: string; label: string; text: string } | null;
  types: TypeOption[];
  defaults: VisitValues;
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
          minDate={undefined}
        />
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
