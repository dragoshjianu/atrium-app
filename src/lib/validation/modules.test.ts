import { describe, expect, it } from "vitest";

import { fieldErrors, V } from "./fields";
import { REGISTRY_CODE_MAX, SWITCH_DONE, switchDone, switchSchema } from "./modules";

const CLIENT = "5eed0000-0000-0000-0000-00000000a001";
const errorsOf = (v: unknown) => {
  const r = switchSchema.safeParse(v);
  return r.success ? {} : fieldErrors(r.error);
};

describe("switchSchema", () => {
  it("accepts a client id, a registry code and a state, the seed ids included", () => {
    expect(switchSchema.safeParse({ clientId: CLIENT, code: "hse", active: true }).success).toBe(true);
    expect(switchSchema.safeParse({ clientId: CLIENT, code: "permanent_contractors", active: false }).success).toBe(true);
    expect(switchSchema.safeParse({ clientId: CLIENT, code: "e2e_feature_2", active: false }).success).toBe(true);
  });

  it("refuses a client id that is not a row id", () => {
    expect(errorsOf({ clientId: "acme", code: "hse", active: true })).toEqual({ clientId: V.invalid });
    expect(errorsOf({ clientId: "", code: "hse", active: true })).toEqual({ clientId: V.invalid });
  });

  it("refuses a code outside the format of the registries", () => {
    for (const code of ["", "HSE", "1hse", "_hse", "hse-module", "hse module", "a".repeat(REGISTRY_CODE_MAX + 1)]) {
      expect(errorsOf({ clientId: CLIENT, code, active: true })).toEqual({ code: V.invalid });
    }
    expect(switchSchema.safeParse({ clientId: CLIENT, code: "a".repeat(REGISTRY_CODE_MAX), active: true }).success).toBe(true);
  });

  it("refuses a state that is not a boolean", () => {
    for (const active of ["true", "on", 1, null, undefined]) {
      expect(errorsOf({ clientId: CLIENT, code: "hse", active })).toEqual({ active: V.invalid });
    }
  });
});

describe("switchDone", () => {
  it("gives each switch its key of the fixed set", () => {
    expect(switchDone("module", true)).toBe("moduleActivated");
    expect(switchDone("module", false)).toBe("moduleDeactivated");
    expect(switchDone("feature", true)).toBe("featureActivated");
    expect(switchDone("feature", false)).toBe("featureDeactivated");
    expect([...SWITCH_DONE].sort()).toEqual(
      ["featureActivated", "featureDeactivated", "moduleActivated", "moduleDeactivated"].sort(),
    );
  });
});
