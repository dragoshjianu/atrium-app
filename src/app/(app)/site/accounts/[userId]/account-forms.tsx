"use client";

import { useActionState } from "react";

import { CheckboxGroupField, FormMessage, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { NAME_MAX } from "@/lib/validation/limits";

import { renameSiteAccountAction, updateMemberRolesAction } from "./actions";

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

export function SiteAccountNameForm({
  userId,
  displayName,
  labels,
}: {
  userId: string;
  displayName: string;
  labels: { displayName: string; submit: string };
}) {
  const [state, action, pending] = useActionState(renameSiteAccountAction.bind(null, userId), null);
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

export function MemberRolesForm({
  userId,
  roles,
  labels,
}: {
  userId: string;
  roles: { isHost: boolean; isHse: boolean };
  labels: { roles: string; host: string; hse: string; submit: string };
}) {
  const [state, action, pending] = useActionState(updateMemberRolesAction.bind(null, userId), null);
  const checked = (name: "isHost" | "isHse") => (state === null ? roles[name] : state.values[name] === "on");
  return (
    <form action={action} noValidate aria-label={labels.submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <CheckboxGroupField
          name="roles"
          legend={labels.roles}
          error={state?.errors.roles}
          options={[
            { name: "isHost", label: labels.host, defaultChecked: checked("isHost") },
            { name: "isHse", label: labels.hse, defaultChecked: checked("isHse") },
          ]}
        />
        <Submit pending={pending} label={labels.submit} />
      </FieldGroup>
    </form>
  );
}
