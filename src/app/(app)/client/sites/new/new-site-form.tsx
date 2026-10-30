"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormMessage, TextField } from "@/components/form-field";
import { TimeZoneField } from "@/components/time-zone-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { CLIENT_SITES_PATH } from "@/lib/auth/nav";
import { ADDRESS_MAX, EMAIL_MAX, NAME_MAX } from "@/lib/validation/limits";

import { createSiteAction } from "./actions";

export function NewSiteForm({
  labels,
}: {
  labels: {
    name: string;
    address: string;
    timeZone: string;
    timeZonePlaceholder: string;
    timeZoneEmpty: string;
    receptionEmail: string;
    securityEmail: string;
    submit: string;
    cancel: string;
  };
}) {
  const [state, action, pending] = useActionState(createSiteAction, null);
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
          name="address"
          label={labels.address}
          maxLength={ADDRESS_MAX}
          defaultValue={state?.values.address}
          error={state?.errors.address}
        />
        <TimeZoneField
          name="timeZone"
          label={labels.timeZone}
          placeholder={labels.timeZonePlaceholder}
          empty={labels.timeZoneEmpty}
          defaultValue={state?.values.timeZone}
          error={state?.errors.timeZone}
        />
        <TextField
          name="receptionEmail"
          type="email"
          label={labels.receptionEmail}
          autoComplete="off"
          maxLength={EMAIL_MAX}
          defaultValue={state?.values.receptionEmail}
          error={state?.errors.receptionEmail}
        />
        <TextField
          name="securityEmail"
          type="email"
          label={labels.securityEmail}
          autoComplete="off"
          maxLength={EMAIL_MAX}
          defaultValue={state?.values.securityEmail}
          error={state?.errors.securityEmail}
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            {labels.submit}
          </Button>
          <Link href={CLIENT_SITES_PATH} className={buttonVariants({ variant: "outline" })}>
            {labels.cancel}
          </Link>
        </div>
      </FieldGroup>
    </form>
  );
}
