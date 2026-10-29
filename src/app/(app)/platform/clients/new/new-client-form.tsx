"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormMessage, TextField } from "@/components/form-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { PLATFORM_CLIENTS_PATH } from "@/lib/auth/nav";
import { EMAIL_MAX, NAME_MAX } from "@/lib/validation/limits";

import { createClientAction } from "./actions";

export function NewClientForm({
  labels,
}: {
  labels: { name: string; adminDisplayName: string; adminEmail: string; submit: string; cancel: string };
}) {
  const [state, action, pending] = useActionState(createClientAction, null);
  return (
    <form action={action} noValidate className="max-w-md">
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="name"
          label={labels.name}
          maxLength={NAME_MAX}
          defaultValue={state?.values.name}
          error={state?.errors.name}
        />
        <TextField
          name="adminDisplayName"
          label={labels.adminDisplayName}
          autoComplete="off"
          maxLength={NAME_MAX}
          defaultValue={state?.values.adminDisplayName}
          error={state?.errors.adminDisplayName}
        />
        <TextField
          name="adminEmail"
          type="email"
          label={labels.adminEmail}
          autoComplete="off"
          maxLength={EMAIL_MAX}
          defaultValue={state?.values.adminEmail}
          error={state?.errors.adminEmail}
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            {labels.submit}
          </Button>
          <Link href={PLATFORM_CLIENTS_PATH} className={buttonVariants({ variant: "outline" })}>
            {labels.cancel}
          </Link>
        </div>
      </FieldGroup>
    </form>
  );
}
