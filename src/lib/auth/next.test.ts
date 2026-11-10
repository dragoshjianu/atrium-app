import { describe, expect, it } from "vitest";

import { NEXT_MAX, safeNext, signInErrorPath, signInQuery } from "./next";

describe("safeNext (J13)", () => {
  it("keeps a path of the same origin, with its query", () => {
    expect(safeNext("/approvals")).toBe("/approvals");
    expect(safeNext("/visits/5eed0000-0000-0000-0000-000000000001?done=updated")).toBe(
      "/visits/5eed0000-0000-0000-0000-000000000001?done=updated",
    );
    expect(safeNext("/")).toBe("/");
  });

  it("refuses anything that could leave the origin", () => {
    for (const value of ["//evil.test", "/\\evil.test", "https://evil.test/approvals", "evil.test", "/a//b", "\\\\evil"]) {
      expect(safeNext(value)).toBe("/");
    }
    expect(safeNext("/a\nb")).toBe("/");
    expect(safeNext("/a\tb")).toBe("/");
  });

  it("refuses the sign-in page itself, an empty value, a non-string and a value over 512 characters", () => {
    for (const value of ["/sign-in", "/sign-in?next=/approvals", "/sign-in/x", "", null, undefined, 42, ["/approvals"]]) {
      expect(safeNext(value)).toBe("/");
    }
    expect(safeNext("/sign-inx")).toBe("/sign-inx");
    expect(safeNext("/" + "a".repeat(NEXT_MAX - 1))).toHaveLength(NEXT_MAX);
    expect(safeNext("/" + "a".repeat(NEXT_MAX))).toBe("/");
  });
});

describe("signInQuery", () => {
  it("carries the path and the query of the request", () => {
    expect(signInQuery("/approvals", "")).toBe("?next=%2Fapprovals");
    expect(signInQuery("/arrivals", "?done=notified")).toBe("?next=%2Farrivals%3Fdone%3Dnotified");
  });

  it("adds nothing for the home page or a refused path", () => {
    expect(signInQuery("/", "")).toBe("");
    expect(signInQuery("/a//b", "")).toBe("");
  });
});

describe("signInErrorPath", () => {
  it("keeps the return URL after a failed sign-in", () => {
    expect(signInErrorPath("failed", "/")).toBe("/sign-in?error=failed");
    expect(signInErrorPath("missing", "/approvals")).toBe("/sign-in?error=missing&next=%2Fapprovals");
  });
});
