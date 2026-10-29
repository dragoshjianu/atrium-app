import { describe, expect, it } from "vitest";

import { fieldErrors, V } from "./fields";
import { setPasswordSchema } from "./password";

const errorsOf = (v: unknown) => {
  const r = setPasswordSchema.safeParse(v);
  return r.success ? {} : fieldErrors(r.error);
};

describe("setPasswordSchema", () => {
  it("accepts 12 to 72 characters typed twice", () => {
    expect(errorsOf({ password: "x".repeat(12), confirm: "x".repeat(12) })).toEqual({});
    expect(errorsOf({ password: "x".repeat(72), confirm: "x".repeat(72) })).toEqual({});
  });

  it("refuses 11 characters and more than 72", () => {
    expect(errorsOf({ password: "x".repeat(11), confirm: "x".repeat(11) })).toEqual({ password: V.passwordTooShort });
    expect(errorsOf({ password: "x".repeat(73), confirm: "x".repeat(73) })).toEqual({ password: V.passwordTooLong });
  });

  it("refuses a confirmation that differs", () => {
    expect(errorsOf({ password: "x".repeat(12), confirm: "y".repeat(12) })).toEqual({ confirm: V.passwordMismatch });
  });

  it("refuses missing fields with the required key", () => {
    expect(errorsOf({})).toEqual({ password: V.required, confirm: V.required });
  });
});
