"use client";

import { useActionState } from "react";

import { FormMessage, TextField } from "@/components/form-field";
import { TimeZoneField } from "@/components/time-zone-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { SharedKind } from "@/lib/accounts/roles";
import { ADDRESS_MAX, EMAIL_MAX, NAME_MAX } from "@/lib/validation/limits";

import { inviteSharedAction, updateSiteAction } from "./actions";

export function SiteForm({
  site,
  labels,
}: {
  site: { id: string; name: string; address: string; timeZone: string };
  labels: {
    name: string;
    address: string;
    timeZone: string;
    timeZonePlaceholder: string;
    timeZoneEmpty: string;
    submit: string;
  };
}) {
  const [state, action, pending] = useActionState(updateSiteAction.bind(null, site.id), null);
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="name"
          label={labels.name}
          maxLength={NAME_MAX}
          defaultValue={state?.values.name ?? site.name}
          error={state?.errors.name}
        />
        <TextField
          name="address"
          label={labels.address}
          maxLength={ADDRESS_MAX}
          defaultValue={state?.values.address ?? site.address}
          error={state?.errors.address}
        />
        <TimeZoneField
          name="timeZone"
          label={labels.timeZone}
          placeholder={labels.timeZonePlaceholder}
          empty={labels.timeZoneEmpty}
          defaultValue={state?.values.timeZone ?? site.timeZone}
          error={state?.errors.timeZone}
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

export function SharedInviteForm({
  siteId,
  kind,
  labels,
}: {
  siteId: string;
  kind: SharedKind;
  labels: { form: string; email: string; submit: string };
}) {
  const [state, action, pending] = useActionState(inviteSharedAction.bind(null, siteId, kind), null);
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
