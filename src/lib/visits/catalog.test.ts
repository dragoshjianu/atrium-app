import { describe, expect, it } from "vitest";

import messages from "@/messages/en.json";

import type { HostNotice, VisitorNotice } from "./notices";

// The emails build their keys from the notice names (docs/app.md, Y12, X11): each one must be in the catalog.
describe("the email catalog", () => {
  it("has a subject and an intro for every notice", () => {
    const hosts: HostNotice[] = ["created", "assigned", "removed", "updated", "cancelled"];
    const visitors: VisitorNotice[] = ["invitation", "update", "cancelled"];
    for (const notice of hosts) {
      expect(typeof messages.mail.host[notice].subject).toBe("string");
      expect(typeof messages.mail.host[notice].intro).toBe("string");
    }
    for (const notice of visitors) {
      expect(typeof messages.mail.visitor[notice].subject).toBe("string");
      expect(typeof messages.mail.visitor[notice].intro).toBe("string");
    }
    expect(messages.mail.hostField).toBe("Host: {value}");
  });
});
