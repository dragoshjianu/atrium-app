"use client";

import { useActionState } from "react";

import { FormMessage, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { EMAIL_MAX, NAME_MAX } from "@/lib/validation/limits";

import { inviteClientAdminAction, renameClientAction } from "./actions";

export function RenameClientForm({
  clientId,
  name,
  labels,
}: {
  clientId: string;
  name: string;
  labels: { name: string; submit: string };
}) {
  const [state, action, pending] = useActionState(renameClientAction.bind(null, clientId), null);
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="name"
          label={labels.name}
          maxLength={NAME_MAX}
          defaultValue={state?.values.name ?? name}
          error={state?.errors.name}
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

export function InviteClientAdminForm({
  clientId,
  labels,
}: {
  clientId: string;
  labels: { displayName: string; email: string; submit: string };
}) {
  const [state, action, pending] = useActionState(inviteClientAdminAction.bind(null, clientId), null);
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="displayName"
          label={labels.displayName}
          autoComplete="off"
          maxLength={NAME_MAX}
          defaultValue={state?.values.displayName}
          error={state?.errors.displayName}
        />
        <TextField
          name="email"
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
