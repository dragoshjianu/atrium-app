import { describe, expect, it } from "vitest";

import { isMailAddress, parseFrom, smtpConfig } from "./config";

const local = { SMTP_HOST: "127.0.0.1", SMTP_PORT: "54325", SMTP_FROM: "ATRIUM <no-reply@atrium.test>" };

describe("smtpConfig", () => {
  it("reads the local Mailpit: no TLS on the loopback, no authentication", () => {
    expect(smtpConfig(local)).toEqual({
      host: "127.0.0.1",
      port: 54325,
      secure: false,
      requireTLS: false,
      auth: null,
      from: { name: "ATRIUM", address: "no-reply@atrium.test" },
    });
  });

  it("reads the SMTP of Resend on port 465: TLS from the start, with authentication", () => {
    const c = smtpConfig({ ...local, SMTP_HOST: "smtp.resend.com", SMTP_PORT: "465", SMTP_USER: "resend", SMTP_PASSWORD: "x" });
    expect(c).toMatchObject({ secure: true, requireTLS: false, auth: { user: "resend", pass: "x" } });
  });

  it("requires STARTTLS on any other port of a host that is not the loopback", () => {
    expect(smtpConfig({ ...local, SMTP_HOST: "smtp.resend.com", SMTP_PORT: "587" })).toMatchObject({
      secure: false,
      requireTLS: true,
    });
    expect(smtpConfig({ ...local, SMTP_HOST: "localhost" })).toMatchObject({ requireTLS: false });
  });

  it("returns null when a setting is missing or invalid", () => {
    expect(smtpConfig({})).toBeNull();
    expect(smtpConfig({ ...local, SMTP_HOST: " " })).toBeNull();
    expect(smtpConfig({ ...local, SMTP_HOST: "a b" })).toBeNull();
    expect(smtpConfig({ ...local, SMTP_PORT: "" })).toBeNull();
    expect(smtpConfig({ ...local, SMTP_PORT: "0" })).toBeNull();
    expect(smtpConfig({ ...local, SMTP_PORT: "65536" })).toBeNull();
    expect(smtpConfig({ ...local, SMTP_PORT: "25x" })).toBeNull();
    expect(smtpConfig({ ...local, SMTP_FROM: "" })).toBeNull();
    expect(smtpConfig({ ...local, SMTP_PASSWORD: "secret" })).toBeNull();
  });
});

describe("parseFrom", () => {
  it("accepts a name with an address, or a bare address", () => {
    expect(parseFrom("ATRIUM <no-reply@atrium.test>")).toEqual({ name: "ATRIUM", address: "no-reply@atrium.test" });
    expect(parseFrom(" no-reply@atrium.test ")).toEqual({ name: "", address: "no-reply@atrium.test" });
  });

  it("refuses quotes, a second address or a line break", () => {
    expect(parseFrom('"A" <a@atrium.test>')).toBeNull();
    expect(parseFrom("A <a@atrium.test>, B <b@atrium.test>")).toBeNull();
    expect(parseFrom("A\n <a@atrium.test>")).toBeNull();
    expect(parseFrom("not an address")).toBeNull();
  });
});

describe("isMailAddress", () => {
  it("accepts one plain address", () => {
    expect(isMailAddress("visitor@example.com")).toBe(true);
  });

  it("refuses lists, names, comments and groups, the input of the addressparser advisories (Y2)", () => {
    for (const v of [
      "a@example.com, b@example.com",
      "a@example.com; b@example.com",
      "A <a@example.com>",
      "a@example.com (x) b@example.com",
      "g: a@example.com;",
      '"a>b"@example.com',
      "",
      "a@example.com\r\nBcc: b@example.com",
    ]) {
      expect(isMailAddress(v)).toBe(false);
    }
  });

  it("refuses an address longer than 254 characters", () => {
    expect(isMailAddress("a".repeat(64) + "@" + "b".repeat(186) + ".com")).toBe(false);
  });
});
