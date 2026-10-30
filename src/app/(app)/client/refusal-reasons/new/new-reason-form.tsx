"use client";

import { useActionState } from "react";

import { FormMessage, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { CODE_MAX, NAME_MAX } from "@/lib/validation/limits";

import { createReasonAction } from "./actions";

export function NewReasonForm({
  labels,
}: {
  labels: { code: string; codeText: string; label: string; submit: string };
}) {
  const [state, action, pending] = useActionState(createReasonAction, null);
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
