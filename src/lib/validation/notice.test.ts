import { describe, expect, it } from "vitest";

import { V } from "./fields";
import { NOTICE_MAX } from "./limits";
import { noticeBody, noticeSchema } from "./notice";

describe("a new version of the privacy notice (J1, J3, K9)", () => {
  it("stores the line breaks of a textarea as LF, without blank space at the ends", () => {
    expect(noticeBody("  First line\r\nSecond line\r\n\r\n")).toBe("First line\nSecond line");
    expect(noticeBody("a\rb")).toBe("a\nb");
    expect(noticeBody(null)).toBe("");
  });

  it("refuses a blank text, one over 20000 characters and one equal to the current version", () => {
    const first = noticeSchema(null);
    expect(first.safeParse("Text").success).toBe(true);
    expect(first.safeParse("").error?.issues[0].message).toBe(V.required);
    expect(first.safeParse("x".repeat(NOTICE_MAX)).success).toBe(true);
    expect(first.safeParse("x".repeat(NOTICE_MAX + 1)).error?.issues[0].message).toBe(V.tooLong);
    const next = noticeSchema("Text");
    expect(next.safeParse("Text").error?.issues[0].message).toBe(V.noticeSame);
    expect(next.safeParse("Text v2").success).toBe(true);
  });
});
