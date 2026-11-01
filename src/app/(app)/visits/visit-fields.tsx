"use client";

import { useState } from "react";

import { SelectField, TextAreaField, TextField } from "@/components/form-field";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { PURPOSE_MAX } from "@/lib/validation/limits";

export type TypeOption = {
  value: string;
  label: string;
  requires_email: boolean;
  requires_phone: boolean;
  requires_company: boolean;
  requires_vehicle_plate: boolean;
};

export type VisitFieldLabels = {
  host: string;
  hostPlaceholder: string;
  type: string;
  typePlaceholder: string;
  requires: string; // "This visit type requires: {fields}."
  requirements: { email: string; phone: string; company: string; vehicle_plate: string };
  purpose: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  timesText: string;
};

export type VisitValues = {
  hostUserId: string;
  visitTypeId: string;
  purpose: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
};

function requirementText(type: TypeOption | undefined, labels: VisitFieldLabels): string | undefined {
  if (type === undefined) return undefined;
  const fields = [
    type.requires_email && labels.requirements.email,
    type.requires_phone && labels.requirements.phone,
    type.requires_company && labels.requirements.company,
    type.requires_vehicle_plate && labels.requirements.vehicle_plate,
  ].filter((f): f is string => typeof f === "string");
  return fields.length === 0 ? undefined : labels.requires.replace("{fields}", fields.join(", "));
}

// The fields of a visit in its create and edit forms (docs/app.md, Y10): the host, chosen or fixed; the visit type,
// with what it requires of the participants; the purpose; a range of days; optional times.
export function VisitFields({
  labels,
  hosts,
  fixedHost,
  types,
  values,
  errors,
  minDate,
}: {
  labels: VisitFieldLabels;
  hosts: { value: string; label: string }[] | null;
  fixedHost: { value: string; label: string; text: string } | null;
  types: TypeOption[];
  values: VisitValues;
  errors: Record<string, string> | undefined;
  minDate: string | undefined;
}) {
  const [typeId, setTypeId] = useState<string>(values.visitTypeId);
  const type = types.find((option) => option.value === typeId);
  return (
    <>
      {hosts !== null ? (
        <SelectField
          name="hostUserId"
          label={labels.host}
          items={hosts}
          placeholder={labels.hostPlaceholder}
          defaultValue={values.hostUserId}
          error={errors?.hostUserId}
        />
      ) : (
        fixedHost !== null && (
          <Field>
            <FieldLabel htmlFor="field-hostUserId">{labels.host}</FieldLabel>
            <input type="hidden" name="hostUserId" value={fixedHost.value} />
            <p id="field-hostUserId" className="text-sm">
              {fixedHost.label}
            </p>
            {fixedHost.text !== "" && <FieldDescription>{fixedHost.text}</FieldDescription>}
          </Field>
        )
      )}
      <SelectField
        name="visitTypeId"
        label={labels.type}
        items={types.map(({ value, label }) => ({ value, label }))}
        placeholder={labels.typePlaceholder}
        defaultValue={values.visitTypeId}
        error={errors?.visitTypeId}
        description={requirementText(type, labels)}
        onValueChange={(value) => setTypeId(value ?? "")}
      />
      <TextAreaField
        name="purpose"
        label={labels.purpose}
        maxLength={PURPOSE_MAX}
        defaultValue={values.purpose}
        error={errors?.purpose}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="startDate"
          type="date"
          label={labels.startDate}
          min={minDate}
          defaultValue={values.startDate}
          error={errors?.startDate}
        />
        <TextField
          name="endDate"
          type="date"
          label={labels.endDate}
          min={minDate}
          defaultValue={values.endDate}
          error={errors?.endDate}
        />
        <TextField
          name="startTime"
          type="time"
          label={labels.startTime}
          required={false}
          defaultValue={values.startTime}
          error={errors?.startTime}
          description={labels.timesText}
        />
        <TextField
          name="endTime"
          type="time"
          label={labels.endTime}
          required={false}
          defaultValue={values.endTime}
          error={errors?.endTime}
        />
      </div>
    </>
  );
}
