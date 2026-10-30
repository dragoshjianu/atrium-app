"use client";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { TIME_ZONES } from "@/lib/validation/time-zones";

// The time zone of a site: a combobox over the list of the form, which filters as one types (docs/app.md,
// step 4b). It submits the chosen name through its hidden input; the server checks it against the same list.
export function TimeZoneField({
  name,
  label,
  placeholder,
  empty,
  defaultValue,
  error,
}: {
  name: string;
  label: string;
  placeholder: string;
  empty: string;
  defaultValue?: string;
  error?: string;
}) {
  const id = `field-${name}`;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Combobox items={TIME_ZONES} name={name} defaultValue={defaultValue || null}>
        <ComboboxInput
          id={id}
          placeholder={placeholder}
          className="w-full"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <ComboboxContent>
          <ComboboxEmpty>{empty}</ComboboxEmpty>
          <ComboboxList>
            {(zone: string) => (
              <ComboboxItem key={zone} value={zone}>
                {zone}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}
