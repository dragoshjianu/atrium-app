"use client";

import { useActionState } from "react";

import { FormMessage, TextField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/validation/fields";

// The six Visitors settings (docs/app.md, U7, U8): every field required for the client values, every field
// optional for the overrides of a site, where an empty field means the client value. Times are HH:MM.
const FIELDS = [
  { name: "autoCheckoutTime", type: "time" },
  { name: "workingHoursStart", type: "time" },
  { name: "workingHoursEnd", type: "time" },
  { name: "hostWaitMinutes", type: "text", maxLength: 3 },
  { name: "numberRetentionMonths", type: "text", maxLength: 5 },
  { name: "retentionMonths", type: "text", maxLength: 5 },
] as const;

export type SettingField = (typeof FIELDS)[number]["name"];

export function SettingsForm({
  action,
  required,
  values,
  labels,
  descriptions,
  submit,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  required: boolean;
  values: Record<SettingField, string>;
  labels: Record<SettingField, string>;
  descriptions: Record<SettingField, string>;
  submit: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} noValidate aria-label={submit}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        {FIELDS.map((field) => (
          <TextField
            key={field.name}
            name={field.name}
            type={field.type}
            label={labels[field.name]}
            required={required}
            inputMode={field.type === "text" ? "numeric" : undefined}
            maxLength={field.type === "text" ? field.maxLength : undefined}
            defaultValue={state?.values[field.name] ?? values[field.name]}
            description={descriptions[field.name]}
            error={state?.errors[field.name]}
          />
        ))}
        <div>
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            {submit}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
