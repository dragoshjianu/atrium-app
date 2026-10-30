"use client";

import { useActionState } from "react";

import { CheckboxField, CheckboxGroupField, FormMessage, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { NAME_MAX } from "@/lib/validation/limits";

import { updateVisitTypeAction } from "./actions";

export function VisitTypeForm({
  typeId,
  values,
  labels,
  requirements,
}: {
  typeId: string;
  values: { label: string; isActive: boolean };
  labels: { label: string; active: string; activeText: string; requirements: string; submit: string };
  requirements: { name: string; label: string; defaultChecked: boolean }[];
}) {
  const [state, action, pending] = useActionState(updateVisitTypeAction.bind(null, typeId), null);
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="label"
          label={labels.label}
          maxLength={NAME_MAX}
          defaultValue={state?.values.label ?? values.label}
          error={state?.errors.label}
        />
        <CheckboxGroupField
          name="requirements"
          legend={labels.requirements}
          options={requirements}
        />
        <CheckboxField
          name="isActive"
          label={labels.active}
          description={labels.activeText}
          defaultChecked={values.isActive}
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
