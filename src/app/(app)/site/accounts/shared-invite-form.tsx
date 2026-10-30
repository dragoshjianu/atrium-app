"use client";

import { useActionState } from "react";

import { FormMessage, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { SharedKind } from "@/lib/accounts/roles";
import { EMAIL_MAX } from "@/lib/validation/limits";

import { inviteSiteSharedAction } from "./actions";

export function SharedInviteForm({
  kind,
  labels,
}: {
  kind: SharedKind;
  labels: { form: string; email: string; submit: string };
}) {
  const [state, action, pending] = useActionState(inviteSiteSharedAction.bind(null, kind), null);
  return (
    <form action={action} noValidate aria-label={labels.form}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="email"
          id={`field-${kind}-email`}
          type="email"
          label={labels.email}
          autoComplete="off"
          maxLength={EMAIL_MAX}
          defaultValue={state?.values.email}
          error={state?.errors.email}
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
