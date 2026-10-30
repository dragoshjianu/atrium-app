// Forms of the Visitors settings: the client values and the overrides of a site (docs/app.md, U7, U8;
// docs/schema/visitors.md, visitor_client_settings and visitor_site_settings). Pure, so that Vitest covers them.

import { z } from "zod";

import type { ClientSettings, SiteOverrides } from "@/lib/settings/overrides";

import { V } from "./fields";
import { RETENTION_MONTHS_MAX, WAIT_MINUTES_MAX, WAIT_MINUTES_MIN } from "./limits";

// A wall-clock time as the form sends it, HH:MM on 24 hours, read in each site's time zone (docs/schema/core.md,
// Timestamps).
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const DIGITS = /^[0-9]{1,6}$/;

function isWhole(value: string, min: number, max: number): boolean {
  return DIGITS.test(value) && Number(value) >= min && Number(value) <= max;
}

const time = z
  .string({ error: V.required })
  .trim()
  .min(1, { error: V.required })
  .refine((value) => TIME.test(value), { error: V.time });

function whole(min: number, max: number, key: string) {
  return z
    .string({ error: V.required })
    .trim()
    .min(1, { error: V.required })
    .refine((value) => isWhole(value, min, max), { error: key })
    .transform(Number);
}

// An override: an empty field means no override for that setting (null).
const optionalTime = z
  .string({ error: V.invalid })
  .trim()
  .refine((value) => value === "" || TIME.test(value), { error: V.time })
  .transform((value) => (value === "" ? null : value));

function optionalWhole(min: number, max: number, key: string) {
  return z
    .string({ error: V.invalid })
    .trim()
    .refine((value) => value === "" || isWhole(value, min, max), { error: key })
    .transform((value) => (value === "" ? null : Number(value)));
}

export const SETTINGS_FIELDS = [
  "autoCheckoutTime",
  "workingHoursStart",
  "workingHoursEnd",
  "hostWaitMinutes",
  "numberRetentionMonths",
  "retentionMonths",
] as const;

// The client values (visitor_client_settings_update): every field set, the working hours end after their start.
export const clientSettingsSchema = z
  .object({
    autoCheckoutTime: time,
    workingHoursStart: time,
    workingHoursEnd: time,
    hostWaitMinutes: whole(WAIT_MINUTES_MIN, WAIT_MINUTES_MAX, V.waitMinutes),
    numberRetentionMonths: whole(1, RETENTION_MONTHS_MAX, V.retention),
    retentionMonths: whole(1, RETENTION_MONTHS_MAX, V.retention),
  })
  .refine((s) => s.workingHoursEnd > s.workingHoursStart, { path: ["workingHoursEnd"], error: V.workingHours });

// The overrides of a site: each field may be empty; the working hours are set as a pair, the end after the start.
export const siteOverridesSchema = z
  .object({
    autoCheckoutTime: optionalTime,
    workingHoursStart: optionalTime,
    workingHoursEnd: optionalTime,
    hostWaitMinutes: optionalWhole(WAIT_MINUTES_MIN, WAIT_MINUTES_MAX, V.waitMinutes),
    numberRetentionMonths: optionalWhole(1, RETENTION_MONTHS_MAX, V.retention),
    retentionMonths: optionalWhole(1, RETENTION_MONTHS_MAX, V.retention),
  })
  .refine((s) => (s.workingHoursStart === null) === (s.workingHoursEnd === null), {
    path: ["workingHoursEnd"],
    error: V.workingHoursPair,
  })
  .refine((s) => s.workingHoursStart === null || s.workingHoursEnd === null || s.workingHoursEnd > s.workingHoursStart, {
    path: ["workingHoursEnd"],
    error: V.workingHours,
  });

// The columns of a parsed form: ClientSettings for the client form, SiteOverrides for the form of a site.
export function settingsColumns<S extends z.infer<typeof clientSettingsSchema> | z.infer<typeof siteOverridesSchema>>(
  s: S,
) {
  return {
    auto_checkout_time: s.autoCheckoutTime,
    working_hours_start: s.workingHoursStart,
    working_hours_end: s.workingHoursEnd,
    host_wait_minutes: s.hostWaitMinutes,
    number_retention_months: s.numberRetentionMonths,
    retention_months: s.retentionMonths,
  } as S extends z.infer<typeof clientSettingsSchema> ? ClientSettings : SiteOverrides;
}

// The form field of each column, to put a database-side message on the right field.
export const FIELD_OF = {
  auto_checkout_time: "autoCheckoutTime",
  working_hours_start: "workingHoursStart",
  working_hours_end: "workingHoursEnd",
  host_wait_minutes: "hostWaitMinutes",
  number_retention_months: "numberRetentionMonths",
  retention_months: "retentionMonths",
} as const satisfies Record<keyof ClientSettings, (typeof SETTINGS_FIELDS)[number]>;
