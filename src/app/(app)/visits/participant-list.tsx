"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { EMAIL_MAX, NAME_MAX, PHONE_MAX, PLATE_MAX } from "@/lib/validation/limits";

import { autofillVisitor } from "./autofill";

type FieldName = "email" | "first_name" | "last_name" | "company_name" | "phone" | "vehicle_plate";

type Draft = Record<FieldName, string> & {
  key: number;
  // A known visitor (X4): the names, and the phone when one is stored, come from the record and are read-only.
  known: { phone: boolean } | null;
  lookedUp: string;
};

export type ParticipantLabels = {
  participant: string; // "Participant {number}"
  add: string;
  remove: string; // "Remove participant {number}"
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  phone: string;
  plate: string;
  known: string;
};

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const empty = (key: number): Draft => ({
  key,
  email: "",
  first_name: "",
  last_name: "",
  company_name: "",
  phone: "",
  vehicle_plate: "",
  known: null,
  lookedUp: "",
});

// The participant rows of a visit form (docs/app.md, Y10, X4): 1 to `max` rows, each sent as p<i>_<field>. The inputs
// are controlled, so they keep their values when React resets the form after a failed action. On leaving a valid
// email the row asks visitor_autofill; on a match the names and a stored phone become read-only and the company is
// filled and stays editable; changing the email clears them again. Without the lookup the form still submits, and
// the RPC keeps the stored names of a match (Y6).
export function ParticipantList({
  max,
  labels,
  errors,
}: {
  max: number;
  labels: ParticipantLabels;
  errors: Record<string, string> | undefined;
}) {
  const next = useRef(1);
  const [rows, setRows] = useState<Draft[]>([empty(0)]);

  const update = (key: number, change: (row: Draft) => Draft) =>
    setRows((current) => current.map((row) => (row.key === key ? change(row) : row)));

  const changeEmail = (key: number, email: string) =>
    update(key, (row) =>
      row.known === null
        ? { ...row, email }
        : { ...row, email, first_name: "", last_name: "", phone: row.known.phone ? "" : row.phone, known: null, lookedUp: "" },
    );

  const lookUp = async (key: number, value: string) => {
    const email = value.trim().toLowerCase();
    const row = rows.find((r) => r.key === key);
    if (row === undefined || !MAIL.test(email) || email === row.lookedUp) return;
    update(key, (r) => ({ ...r, lookedUp: email }));
    const match = await autofillVisitor(email);
    update(key, (r) => {
      if (r.email.trim().toLowerCase() !== email) return r;
      if (match === null) return r.known === null ? r : { ...r, first_name: "", last_name: "", known: null };
      return {
        ...r,
        first_name: match.firstName,
        last_name: match.lastName,
        company_name: match.companyName ?? r.company_name,
        phone: match.phone ?? (r.known?.phone ? "" : r.phone),
        known: { phone: match.phone !== null },
      };
    });
  };

  const input = (row: Draft, index: number, field: FieldName, label: string, maxLength: number, readOnly = false) => {
    const name = `p${index}_${field}`;
    const id = `p${index}-${field}`;
    const error = errors?.[name];
    return (
      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Input
          id={id}
          name={name}
          type={field === "email" ? "email" : "text"}
          value={row[field]}
          maxLength={maxLength}
          readOnly={readOnly}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) =>
            field === "email"
              ? changeEmail(row.key, event.target.value)
              : update(row.key, (r) => ({ ...r, [field]: event.target.value }))
          }
          onBlur={field === "email" ? (event) => void lookUp(row.key, event.target.value) : undefined}
        />
        {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      </Field>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {rows.map((row, index) => {
        const number = String(index + 1);
        return (
          <FieldSet key={row.key} className="rounded-lg border p-4">
            <FieldLegend variant="label">{labels.participant.replace("{number}", number)}</FieldLegend>
            <div className="grid gap-4 sm:grid-cols-2">
              {input(row, index, "email", labels.email, EMAIL_MAX)}
              <div className="hidden sm:block" />
              {input(row, index, "first_name", labels.firstName, NAME_MAX, row.known !== null)}
              {input(row, index, "last_name", labels.lastName, NAME_MAX, row.known !== null)}
              {input(row, index, "company_name", labels.company, NAME_MAX)}
              {input(row, index, "phone", labels.phone, PHONE_MAX, row.known?.phone === true)}
              {input(row, index, "vehicle_plate", labels.plate, PLATE_MAX)}
            </div>
            {row.known !== null && <FieldDescription>{labels.known}</FieldDescription>}
            {max > 1 && rows.length > 1 && (
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
                >
                  {labels.remove.replace("{number}", number)}
                </Button>
              </div>
            )}
          </FieldSet>
        );
      })}
      {rows.length < max && (
        <div>
          <Button type="button" variant="outline" onClick={() => setRows((current) => [...current, empty(next.current++)])}>
            {labels.add}
          </Button>
        </div>
      )}
    </div>
  );
}
