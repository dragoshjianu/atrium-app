"use client";

import { useActionState } from "react";

import { CheckboxField, CheckboxGroupField, FormMessage, SelectField, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { NAME_MAX } from "@/lib/validation/limits";

import { assignSiteAction, renameAccountAction, setClientAdminAction, updateRolesAction } from "./actions";

type RoleLabels = { roles: string; responsible: string; host: string; hse: string };
type Roles = { isResponsible: boolean; isHost: boolean; isHse: boolean };

function roleOptions(labels: RoleLabels, values: Record<string, string> | undefined, roles: Roles) {
  const checked = (name: keyof Roles) => (values === undefined ? roles[name] : values[name] === "on");
  return [
    { name: "isResponsible", label: labels.responsible, defaultChecked: checked("isResponsible") },
    { name: "isHost", label: labels.host, defaultChecked: checked("isHost") },
    { name: "isHse", label: labels.hse, defaultChecked: checked("isHse") },
  ];
}

function Submit({ pending, label }: { pending: boolean; label: string }) {
  return (
    <div>
      <Button type="submit" disabled={pending}>
        {pending && <Spinner />}
        {label}
      </Button>
    </div>
  );
}

export function AccountNameForm({
  userId,
  displayName,
  labels,
}: {
  userId: string;
  displayName: string;
  labels: { displayName: string; submit: string };
}) {
  const [state, action, pending] = useActionState(renameAccountAction.bind(null, userId), null);
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextField
          name="displayName"
          label={labels.displayName}
          autoComplete="off"
          maxLength={NAME_MAX}
          defaultValue={state?.values.displayName ?? displayName}
          error={state?.errors.displayName}
        />
        <Submit pending={pending} label={labels.submit} />
      </FieldGroup>
    </form>
  );
}

export function ClientAdminForm({
  userId,
  isClientAdmin,
  labels,
}: {
  userId: string;
  isClientAdmin: boolean;
  labels: { clientAdmin: string; submit: string };
}) {
  const [state, action, pending] = useActionState(setClientAdminAction.bind(null, userId), null);
  const checked = state === null ? isClientAdmin : state.values.isClientAdmin === "on";
  return (
    <form action={action} noValidate aria-label={labels.clientAdmin}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <CheckboxField name="isClientAdmin" label={labels.clientAdmin} defaultChecked={checked} />
        <Submit pending={pending} label={labels.submit} />
      </FieldGroup>
    </form>
  );
}

export function SiteRolesForm({
  userId,
  roles,
  labels,
}: {
  userId: string;
  roles: Roles;
  labels: RoleLabels & { submit: string };
}) {
  const [state, action, pending] = useActionState(updateRolesAction.bind(null, userId), null);
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <CheckboxGroupField
          name="roles"
          legend={labels.roles}
          error={state?.errors.roles}
          options={roleOptions(labels, state?.values, roles)}
        />
        <Submit pending={pending} label={labels.submit} />
      </FieldGroup>
    </form>
  );
}

export function AssignSiteForm({
  userId,
  sites,
  labels,
}: {
  userId: string;
  sites: { value: string; label: string }[];
  labels: RoleLabels & { site: string; placeholder: string; submit: string };
}) {
  const [state, action, pending] = useActionState(assignSiteAction.bind(null, userId), null);
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <SelectField
          name="siteId"
          label={labels.site}
          items={sites}
          placeholder={labels.placeholder}
          defaultValue={state?.values.siteId}
          error={state?.errors.siteId}
        />
        <CheckboxGroupField
          name="roles"
          legend={labels.roles}
          error={state?.errors.roles}
          options={roleOptions(labels, state?.values, { isResponsible: false, isHost: false, isHse: false })}
        />
        <Submit pending={pending} label={labels.submit} />
      </FieldGroup>
    </form>
  );
}
