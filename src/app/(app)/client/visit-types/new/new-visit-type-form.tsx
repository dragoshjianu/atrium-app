"use client";

import { useActionState } from "react";

import { CheckboxGroupField, FormMessage, SelectField, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { CODE_MAX, NAME_MAX } from "@/lib/validation/limits";

import { createVisitTypeAction } from "./actions";

export function NewVisitTypeForm({
  labels,
  zones,
  requirements,
}: {
  labels: {
    code: string;
    codeText: string;
    label: string;
    zone: string;
    zonePlaceholder: string;
    requirements: string;
    submit: string;
  };
  zones: { value: string; label: string }[];
  requirements: { name: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(createVisitTypeAction, null);
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="label"
          label={labels.label}
          maxLength={NAME_MAX}
          defaultValue={state?.values.label}
          error={state?.errors.label}
        />
        <TextField
          name="code"
          label={labels.code}
          maxLength={CODE_MAX}
          autoComplete="off"
          description={labels.codeText}
          defaultValue={state?.values.code}
          error={state?.errors.code}
        />
        <SelectField
          name="zone"
          label={labels.zone}
          items={zones}
          placeholder={labels.zonePlaceholder}
          defaultValue={state?.values.zone}
          error={state?.errors.zone}
        />
        <CheckboxGroupField
          name="requirements"
          legend={labels.requirements}
          options={requirements}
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
