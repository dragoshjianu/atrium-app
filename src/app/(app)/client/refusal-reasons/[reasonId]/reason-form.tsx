"use client";

import { useActionState } from "react";

import { CheckboxField, FormMessage, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { NAME_MAX } from "@/lib/validation/limits";

import { updateReasonAction } from "./actions";

export function ReasonForm({
  reasonId,
  values,
  labels,
}: {
  reasonId: string;
  values: { label: string; isActive: boolean };
  labels: { label: string; active: string; activeText: string; submit: string };
}) {
  const [state, action, pending] = useActionState(updateReasonAction.bind(null, reasonId), null);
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
