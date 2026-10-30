"use client";

import Link from "next/link";
import { useActionState } from "react";

import { CheckboxGroupField, FormMessage, TextField } from "@/components/form-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { SITE_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { EMAIL_MAX, NAME_MAX } from "@/lib/validation/limits";

import { createSiteAccountAction } from "./actions";

export function NewSiteAccountForm({
  labels,
}: {
  labels: {
    displayName: string;
    email: string;
    roles: string;
    host: string;
    hse: string;
    submit: string;
    cancel: string;
  };
}) {
  const [state, action, pending] = useActionState(createSiteAccountAction, null);
  const values = state?.values;
  return (
    <form action={action} noValidate className="max-w-md">
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="displayName"
          label={labels.displayName}
          autoComplete="off"
          maxLength={NAME_MAX}
          defaultValue={values?.displayName}
          error={state?.errors.displayName}
        />
        <TextField
          name="email"
          type="email"
          label={labels.email}
          autoComplete="off"
          maxLength={EMAIL_MAX}
          defaultValue={values?.email}
          error={state?.errors.email}
        />
        <CheckboxGroupField
          name="roles"
          legend={labels.roles}
          error={state?.errors.roles}
          options={[
            { name: "isHost", label: labels.host, defaultChecked: values?.isHost === "on" },
            { name: "isHse", label: labels.hse, defaultChecked: values?.isHse === "on" },
          ]}
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            {labels.submit}
          </Button>
          <Link href={SITE_ACCOUNTS_PATH} className={buttonVariants({ variant: "outline" })}>
            {labels.cancel}
          </Link>
        </div>
      </FieldGroup>
    </form>
  );
}
