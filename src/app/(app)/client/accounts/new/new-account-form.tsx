"use client";

import Link from "next/link";
import { useActionState } from "react";

import { CheckboxField, CheckboxGroupField, FormMessage, SelectField, TextField } from "@/components/form-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { CLIENT_ACCOUNTS_PATH } from "@/lib/auth/nav";
import { EMAIL_MAX, NAME_MAX } from "@/lib/validation/limits";

import { createAccountAction } from "./actions";

export function NewAccountForm({
  sites,
  labels,
}: {
  sites: { value: string; label: string }[];
  labels: {
    displayName: string;
    email: string;
    clientAdmin: string;
    clientAdminText: string;
    site: string;
    roles: string;
    responsible: string;
    host: string;
    hse: string;
    submit: string;
    cancel: string;
  };
}) {
  const [state, action, pending] = useActionState(createAccountAction, null);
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
        <CheckboxField
          name="isClientAdmin"
          label={labels.clientAdmin}
          description={labels.clientAdminText}
          defaultChecked={values?.isClientAdmin === "on"}
        />
        <SelectField
          name="siteId"
          label={labels.site}
          items={sites}
          defaultValue={values?.siteId ?? sites[0]?.value}
          error={state?.errors.siteId}
        />
        <CheckboxGroupField
          name="roles"
          legend={labels.roles}
          error={state?.errors.roles}
          options={[
            { name: "isResponsible", label: labels.responsible, defaultChecked: values?.isResponsible === "on" },
            { name: "isHost", label: labels.host, defaultChecked: values?.isHost === "on" },
            { name: "isHse", label: labels.hse, defaultChecked: values?.isHse === "on" },
          ]}
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            {labels.submit}
          </Button>
          <Link href={CLIENT_ACCOUNTS_PATH} className={buttonVariants({ variant: "outline" })}>
            {labels.cancel}
          </Link>
        </div>
      </FieldGroup>
    </form>
  );
}
