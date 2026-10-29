"use client";

import { useActionState } from "react";

import { FormMessage, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/validation/limits";

import { setPassword } from "./actions";

export function SetPasswordForm({
  labels,
}: {
  labels: { password: string; confirm: string; submit: string };
}) {
  const [state, action, pending] = useActionState(setPassword, null);
  return (
    <form action={action} noValidate>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="password"
          type="password"
          label={labels.password}
          autoComplete="new-password"
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          error={state?.errors.password}
        />
        <TextField
          name="confirm"
          type="password"
          label={labels.confirm}
          autoComplete="new-password"
          error={state?.errors.confirm}
        />
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          {labels.submit}
        </Button>
      </FieldGroup>
    </form>
  );
}
