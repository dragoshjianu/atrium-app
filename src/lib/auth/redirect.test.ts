import { describe, expect, it } from "vitest";

import { accessRedirect, isPublicPath } from "./redirect";

describe("accessRedirect", () => {
  it("sends an unauthenticated request for a protected path to /sign-in", () => {
    expect(accessRedirect("/", false, false)).toBe("/sign-in");
    expect(accessRedirect("/visits", false, true)).toBe("/sign-in");
  });

  it("lets an unauthenticated request open /sign-in", () => {
    expect(accessRedirect("/sign-in", false, false)).toBeNull();
    expect(accessRedirect("/sign-in", false, true)).toBeNull();
  });

  it("sends a signed-in request for /sign-in to /", () => {
    expect(accessRedirect("/sign-in", true, false)).toBe("/");
  });

  it("lets a signed-in request through everywhere else", () => {
    expect(accessRedirect("/", true, true)).toBeNull();
    expect(accessRedirect("/dev/probe", true, true)).toBeNull();
  });

  it("opens /dev/probe without a session only outside production", () => {
    expect(accessRedirect("/dev/probe", false, false)).toBeNull();
    expect(accessRedirect("/dev/probe", false, true)).toBe("/sign-in");
  });

  it("matches whole path segments only", () => {
    expect(accessRedirect("/sign-in-other", false, false)).toBe("/sign-in");
    expect(accessRedirect("/dev/prober", false, false)).toBe("/sign-in");
    expect(accessRedirect("/sign-in/extra", true, false)).toBe("/");
  });
});

describe("isPublicPath", () => {
  it("lists /sign-in always and /dev/probe outside production", () => {
    expect(isPublicPath("/sign-in", true)).toBe(true);
    expect(isPublicPath("/dev/probe", false)).toBe(true);
    expect(isPublicPath("/dev/probe", true)).toBe(false);
    expect(isPublicPath("/", false)).toBe(false);
  });
});
