import { describe, expect, it } from "vitest";

import messages from "@/messages/en.json";

import { DONE } from "./alerts";
import type { BoardAction, BoardState, BulkKind } from "./board";

// The board, the approvals and the email to the host build their keys from these names (docs/app.md, J8, J9, J12):
// each one must be in the catalog.
describe("the catalog of step 6b", () => {
  it("has a label for every state, action, bar action and feedback", () => {
    const states: BoardState[] = ["expected", "waiting", "noAnswer", "approved", "onSite", "checkedOut", "refused", "sentAway", "blocked"];
    const actions: BoardAction[] = ["notice", "notify", "notifyAgain", "sendAway", "checkIn", "checkOut"];
    const bulk: BulkKind[] = ["notify", "checkIn", "checkOut"];
    for (const state of states) expect(typeof messages.arrivals.state[state]).toBe("string");
    for (const action of actions) expect(typeof messages.arrivals.action[action]).toBe("string");
    for (const kind of bulk) expect(messages.arrivals.bar[kind]).toContain("({count})");
    for (const key of DONE) expect(typeof messages.arrivals.done[key]).toBe("string");
  });

  it("has the email to the host, without the names of the visitors (J9)", () => {
    expect(messages.mail.arrival.subject).toBe("Visitors are waiting for your approval at {site}");
    expect(messages.mail.arrival.intro).toContain("{until} (site time)");
    expect(messages.mail.arrival.link).toBe("Approve or refuse: {link}");
  });
});
