import { describe, expect, it } from "vitest";

import {
  arrivalErrorKey,
  deleteErrorKey,
  E,
  inviteErrorKey,
  passwordErrorKey,
  settingsErrorKey,
  sqlstateKey,
  switchErrorKey,
  visitErrorKey,
} from "./errors";
import { V } from "./fields";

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

describe("visitErrorKey", () => {
  it("puts the same visitor twice on the email field (Y11)", () => {
    expect(visitErrorKey("23505", "duplicate key")).toEqual({ field: "email", key: V.participantTaken, missing: [] });
  });

  it("reads the fields the visit type requires from the Y8 message", () => {
    expect(visitErrorKey("23514", "the visit type requires: email, phone, company, vehicle_plate")).toEqual({
      field: null,
      key: E.typeRequires,
      missing: ["email", "phone", "company", "vehicle_plate"],
    });
    expect(visitErrorKey("23514", "the visit type requires: company").missing).toEqual(["company"]);
  });

  it("puts the rules of the triggers on their fields or their dialogs", () => {
    expect(visitErrorKey("23514", "a visit cannot start before today at its site")).toEqual({ field: "startDate", key: V.startPast, missing: [] });
    expect(visitErrorKey("23514", "an inactive visit type cannot be used").field).toBe("visitTypeId");
    expect(visitErrorKey("23514", "an expected participant lacks a field the new visit type requires").key).toBe(V.typeParticipants);
    expect(visitErrorKey("23514", "the dates of a visit must keep every arrival within them").field).toBe("endDate");
    expect(visitErrorKey("23514", "the host of a visit must be a host of its site").field).toBe("hostUserId");
    expect(visitErrorKey("23514", "a visit with a participant checked in cannot be cancelled").key).toBe(E.visitCheckedIn);
    expect(visitErrorKey("23514", "a participant with an arrival in progress cannot be cancelled").key).toBe(E.participantArriving);
    expect(visitErrorKey("23514", "a cancelled visit cannot change").key).toBe(E.visitCancelled);
    expect(visitErrorKey("23514", "a cancelled visit takes no participant").key).toBe(E.visitCancelled);
  });

  it("gives any other 23514 the generic rule of a visit, and the other codes their usual keys", () => {
    expect(visitErrorKey("23514", "something else")).toEqual({ field: null, key: E.visitRule, missing: [] });
    expect(visitErrorKey("42501", "denied").key).toBe(E.forbidden);
    expect(visitErrorKey("22023", null).key).toBe(E.invalid);
    expect(visitErrorKey(undefined, undefined).key).toBe(E.generic);
  });
});

describe("arrivalErrorKey (J4 to J7, J10 to J12, K7)", () => {
  it("maps the messages of the gates and guards of units 6 and 11 by their exact text", () => {
    expect(arrivalErrorKey("23514", "the client has no privacy notice")).toBe(E.noNotice);
    expect(arrivalErrorKey("23514", "the visitor has not accepted the current privacy notice")).toBe(E.noticeMissing);
    expect(arrivalErrorKey("23514", "the notice accepted is not the current version")).toBe(E.noticeChanged);
    expect(arrivalErrorKey("23514", "the notice is the same as the current version")).toBe(E.noticeSame);
    expect(arrivalErrorKey("23514", "the visit type requires an identity document entered today")).toBe(E.idDocument);
    expect(arrivalErrorKey("23514", "the waiting period has ended")).toBe(E.waitEnded);
    expect(arrivalErrorKey("23514", "the waiting period has not ended")).toBe(E.waitRunning);
    expect(arrivalErrorKey("23514", "the participant is no longer expected or the visit is cancelled")).toBe(E.participantFinal);
    expect(arrivalErrorKey("22023", "the host is notified for 1 to 20 distinct participants")).toBe(E.notifyCount);
  });

  it("gives any other 23514 the state message, and the rest the SQLSTATE message", () => {
    expect(arrivalErrorKey("23514", "arrival transition approved -> expired is not allowed")).toBe(E.arrivalState);
    expect(arrivalErrorKey("23514", "an arrival in this state cannot be sent to the host now")).toBe(E.arrivalState);
    expect(arrivalErrorKey("42501", "only the visit's host approves")).toBe(E.forbidden);
    expect(arrivalErrorKey("22023", "the participants belong to one visit")).toBe(E.invalid);
    expect(arrivalErrorKey(undefined, undefined)).toBe(E.generic);
  });
});
