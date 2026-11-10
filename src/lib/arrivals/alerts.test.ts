import { describe, expect, it } from "vitest";

import { E } from "@/lib/validation/errors";

import { errorQuery, readFeedback } from "./alerts";

describe("the feedback of the board and the approvals (G3, J9, K7)", () => {
  it("round-trips the listed errors and turns the others into the generic one", () => {
    expect(errorQuery(E.noticeChanged)).toBe("?error=noticeChanged");
    expect(readFeedback({ error: "noticeChanged" }).error).toBe(E.noticeChanged);
    expect(errorQuery(E.duplicate)).toBe("?error=generic");
    expect(readFeedback({ error: "toString" }).error).toBeNull();
    expect(readFeedback({ error: "__proto__" }).error).toBeNull();
    expect(readFeedback({ error: ["waitEnded"] }).error).toBeNull();
  });

  it("reads the end of the wait and the failed email only after a notification", () => {
    expect(readFeedback({ done: "notified", until: "10:25", mail: "failed" })).toEqual({
      done: "notified",
      until: "10:25",
      mailFailed: true,
      error: null,
    });
    expect(readFeedback({ done: "notified", until: "24:00" }).until).toBeNull();
    expect(readFeedback({ done: "checkedIn", until: "10:25", mail: "failed" })).toEqual({
      done: "checkedIn",
      until: null,
      mailFailed: false,
      error: null,
    });
    expect(readFeedback({ done: "other" }).done).toBeNull();
  });
});
