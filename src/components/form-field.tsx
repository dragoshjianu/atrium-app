"use client";

import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

// One labelled text input with its error, for the forms of the app (docs/app.md, G2, L3).
export function TextField({
  name,
  id,
  label,
  type = "text",
  defaultValue,
  error,
  autoComplete,
  maxLength,
  minLength,
  required = true,
  inputMode,
  description,
  min,
}: {
  name: string;
  id?: string;
  label: string;
  type?: "text" | "email" | "password" | "time" | "date";
  defaultValue?: string;
  error?: string;
  autoComplete?: string;
  maxLength?: number;
  minLength?: number;
  required?: boolean;
  inputMode?: "numeric";
  description?: string;
  min?: string;
}) {
  const fieldId = id ?? `field-${name}`;
  const describedBy = [description ? `${fieldId}-description` : null, error ? `${fieldId}-error` : null]
    .filter((value) => value !== null)
    .join(" ");
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
      <Input
        id={fieldId}
        name={name}
        type={type}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        maxLength={maxLength}
        minLength={minLength}
        required={required}
        inputMode={inputMode}
        min={min}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      />
      {description && <FieldDescription id={`${fieldId}-description`}>{description}</FieldDescription>}
      {error && <FieldError id={`${fieldId}-error`}>{error}</FieldError>}
    </Field>
  );
}

// One labelled multi-line text with its error, such as the purpose of a visit (docs/app.md, Y10).
export function TextAreaField({
  name,
  label,
  defaultValue,
  error,
  maxLength,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  error?: string;
  maxLength?: number;
}) {
  const fieldId = `field-${name}`;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
      <Textarea
        id={fieldId}
        name={name}
        defaultValue={defaultValue}
        maxLength={maxLength}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
      />
      {error && <FieldError id={`${fieldId}-error`}>{error}</FieldError>}
    </Field>
  );
}

// The message of a form that failed as a whole (a database or auth error).
export function FormMessage({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

// One checkbox with its label and an optional description (docs/app.md, step 4b). Its state is held here and
// submitted as "on" or "" by a hidden input: React resets a form after its action, and the native input of the
// Base UI checkbox would then go back to its first state while the checkbox still shows the current one.
export function CheckboxField({
  name,
  label,
  description,
  defaultChecked = false,
}: {
  name: string;
  label: string;
  description?: string;
  defaultChecked?: boolean;
}) {
  const id = `field-${name}`;
  const [checked, setChecked] = useState(defaultChecked);
  return (
    <Field orientation="horizontal">
      <Checkbox id={id} checked={checked} onCheckedChange={setChecked} />
      <input type="hidden" name={name} value={checked ? "on" : ""} />
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>
    </Field>
  );
}

// A group of checkboxes with one error for the group, such as the roles on a site.
export function CheckboxGroupField({
  name,
  legend,
  options,
  error,
}: {
  name: string;
  legend: string;
  options: { name: string; label: string; defaultChecked?: boolean }[];
  error?: string;
}) {
  const id = `field-${name}`;
  return (
    <FieldSet data-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <FieldGroup className="gap-3">
        {options.map((option) => (
          <CheckboxField key={option.name} {...option} />
        ))}
      </FieldGroup>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </FieldSet>
  );
}

// One labelled select of a short list, with its error. The Base UI select submits the chosen value through its
// hidden input.
export function SelectField({
  name,
  label,
  items,
  placeholder,
  defaultValue,
  error,
  description,
  onValueChange,
}: {
  name: string;
  label: string;
  items: { value: string; label: string }[];
  placeholder?: string;
  defaultValue?: string;
  error?: string;
  description?: string;
  onValueChange?: (value: string | null) => void;
}) {
  const id = `field-${name}`;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        name={name}
        items={items}
        defaultValue={defaultValue || null}
        onValueChange={onValueChange ? (value) => onValueChange(typeof value === "string" ? value : null) : undefined}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}
