import { describe, expect, it } from "vitest";

import { fieldErrors, V } from "./fields";
import { clientSettingsSchema, settingsColumns, siteOverridesSchema } from "./settings";

const client = {
  autoCheckoutTime: "22:00",
  workingHoursStart: "08:00",
  workingHoursEnd: "18:00",
  hostWaitMinutes: "25",
  numberRetentionMonths: "12",
  retentionMonths: "12",
};
const empty = {
  autoCheckoutTime: "",
  workingHoursStart: "",
  workingHoursEnd: "",
  hostWaitMinutes: "",
  numberRetentionMonths: "",
  retentionMonths: "",
};

function errors(schema: typeof clientSettingsSchema | typeof siteOverridesSchema, values: Record<string, string>) {
  const result = schema.safeParse(values);
  return result.success ? {} : fieldErrors(result.error);
}

describe("clientSettingsSchema", () => {
  it("parses the six client values into their columns (U7)", () => {
    expect(settingsColumns(clientSettingsSchema.parse(client))).toEqual({
      auto_checkout_time: "22:00",
      working_hours_start: "08:00",
      working_hours_end: "18:00",
      host_wait_minutes: 25,
      number_retention_months: 12,
      retention_months: 12,
    });
  });

  it("requires every field and checks its range", () => {
    expect(errors(clientSettingsSchema, { ...client, autoCheckoutTime: "" })).toEqual({ autoCheckoutTime: V.required });
    expect(errors(clientSettingsSchema, { ...client, autoCheckoutTime: "24:00" })).toEqual({ autoCheckoutTime: V.time });
    expect(errors(clientSettingsSchema, { ...client, autoCheckoutTime: "9:30" })).toEqual({ autoCheckoutTime: V.time });
    expect(errors(clientSettingsSchema, { ...client, hostWaitMinutes: "4" })).toEqual({ hostWaitMinutes: V.waitMinutes });
    expect(errors(clientSettingsSchema, { ...client, hostWaitMinutes: "121" })).toEqual({ hostWaitMinutes: V.waitMinutes });
    expect(errors(clientSettingsSchema, { ...client, hostWaitMinutes: "2.5" })).toEqual({ hostWaitMinutes: V.waitMinutes });
    expect(errors(clientSettingsSchema, { ...client, retentionMonths: "0" })).toEqual({ retentionMonths: V.retention });
    expect(errors(clientSettingsSchema, { ...client, retentionMonths: "32768" })).toEqual({ retentionMonths: V.retention });
    expect(errors(clientSettingsSchema, { ...client, numberRetentionMonths: "32767" })).toEqual({});
  });

  it("requires the working hours to end after they start", () => {
    expect(errors(clientSettingsSchema, { ...client, workingHoursEnd: "08:00" })).toEqual({ workingHoursEnd: V.workingHours });
    expect(errors(clientSettingsSchema, { ...client, workingHoursStart: "19:00" })).toEqual({ workingHoursEnd: V.workingHours });
  });
});

describe("siteOverridesSchema", () => {
  it("turns empty fields into no override (U8)", () => {
    expect(settingsColumns(siteOverridesSchema.parse(empty))).toEqual({
      auto_checkout_time: null,
      working_hours_start: null,
      working_hours_end: null,
      host_wait_minutes: null,
      number_retention_months: null,
      retention_months: null,
    });
    expect(settingsColumns(siteOverridesSchema.parse({ ...empty, hostWaitMinutes: " 15 ", retentionMonths: "6" }))).toMatchObject({
      host_wait_minutes: 15,
      retention_months: 6,
      auto_checkout_time: null,
    });
  });

  it("sets the working hours as a pair, the end after the start", () => {
    expect(errors(siteOverridesSchema, { ...empty, workingHoursStart: "07:30" })).toEqual({ workingHoursEnd: V.workingHoursPair });
    expect(errors(siteOverridesSchema, { ...empty, workingHoursEnd: "16:30" })).toEqual({ workingHoursEnd: V.workingHoursPair });
    expect(errors(siteOverridesSchema, { ...empty, workingHoursStart: "17:00", workingHoursEnd: "16:30" })).toEqual({
      workingHoursEnd: V.workingHours,
    });
    expect(errors(siteOverridesSchema, { ...empty, workingHoursStart: "07:30", workingHoursEnd: "16:30" })).toEqual({});
  });

  it("checks the range of a value that is set", () => {
    expect(errors(siteOverridesSchema, { ...empty, hostWaitMinutes: "200" })).toEqual({ hostWaitMinutes: V.waitMinutes });
    expect(errors(siteOverridesSchema, { ...empty, numberRetentionMonths: "0" })).toEqual({ numberRetentionMonths: V.retention });
    expect(errors(siteOverridesSchema, { ...empty, autoCheckoutTime: "noon" })).toEqual({ autoCheckoutTime: V.time });
  });
});
