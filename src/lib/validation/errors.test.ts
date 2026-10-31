import { describe, expect, it } from "vitest";

import {
  deleteErrorKey,
  E,
  inviteErrorKey,
  passwordErrorKey,
  settingsErrorKey,
  sqlstateKey,
  switchErrorKey,
} from "./errors";

describe("sqlstateKey", () => {
  it("maps the five SQLSTATEs of L3", () => {
    expect(sqlstateKey("23514")).toBe(E.invariant);
    expect(sqlstateKey("42501")).toBe(E.forbidden);
    expect(sqlstateKey("23505")).toBe(E.duplicate);
    expect(sqlstateKey("22023")).toBe(E.invalid);
    expect(sqlstateKey("23503")).toBe(E.reference);
  });

  it("gives every other code the generic message", () => {
    expect(sqlstateKey("P0001")).toBe(E.generic);
    expect(sqlstateKey("PGRST116")).toBe(E.generic);
    expect(sqlstateKey("toString")).toBe(E.generic);
    expect(sqlstateKey("")).toBe(E.generic);
    expect(sqlstateKey(null)).toBe(E.generic);
    expect(sqlstateKey(undefined)).toBe(E.generic);
  });
});

describe("deleteErrorKey and settingsErrorKey", () => {
  it("give a used catalog entry and an out-of-range setting their own message", () => {
    expect(deleteErrorKey("23503")).toBe(E.inUse);
    expect(deleteErrorKey("42501")).toBe(E.forbidden);
    expect(deleteErrorKey(undefined)).toBe(E.generic);
    expect(settingsErrorKey("23514")).toBe(E.outOfRange);
    expect(settingsErrorKey("23505")).toBe(E.duplicate);
    expect(settingsErrorKey("42501")).toBe(E.forbidden);
    expect(settingsErrorKey(null)).toBe(E.generic);
  });
});

describe("switchErrorKey", () => {
  it("gives the mandatory module the invalid message, not the one of N1 and N2, and the other codes their usual one", () => {
    expect(switchErrorKey("23514")).toBe(E.invalid);
    expect(switchErrorKey("42501")).toBe(E.forbidden);
    expect(switchErrorKey("23503")).toBe(E.reference);
    expect(switchErrorKey("23505")).toBe(E.duplicate);
    expect(switchErrorKey("22023")).toBe(E.invalid);
    expect(switchErrorKey(undefined)).toBe(E.generic);
  });
});

describe("inviteErrorKey and passwordErrorKey", () => {
  it("map the GoTrue codes they know", () => {
    expect(inviteErrorKey("email_exists")).toBe(E.cannotInvite);
    expect(inviteErrorKey("over_email_send_rate_limit")).toBe(E.generic);
    expect(inviteErrorKey(undefined)).toBe(E.generic);
    expect(passwordErrorKey("weak_password")).toBe(E.passwordRejected);
    expect(passwordErrorKey("same_password")).toBe(E.generic);
  });
});
