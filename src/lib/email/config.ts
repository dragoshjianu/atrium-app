// SMTP settings of the email adapter, read from the server environment (docs/app.md F2, Y1 to Y3). Pure: no I/O,
// so Vitest covers it; src/lib/email/smtp.ts does the sending.

import { z } from "zod";

import { EMAIL_MAX } from "@/lib/validation/limits";

export type MailAddress = { name: string; address: string };

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  auth: { user: string; pass: string } | null;
  from: MailAddress;
};

// A send that hangs must not hold a server action for minutes (the nodemailer defaults are 2 and 10 minutes).
export const SMTP_TIMEOUTS = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

const address = z.string().max(EMAIL_MAX).pipe(z.email());

// One address, with no name, list or comment: what a recipient of the app must be. The SMTP adapter checks every
// recipient with it before nodemailer sees it (Y2).
export function isMailAddress(value: string): boolean {
  return address.safeParse(value).success;
}

// SMTP_FROM: "Name <address>" or a bare address. The name may not hold quotes, angle brackets or line breaks.
export function parseFrom(value: string): MailAddress | null {
  const v = value.trim();
  const m = /^([^<>]*?)\s*<([^<>\s]+)>$/.exec(v);
  const name = m ? m[1].trim() : "";
  const addr = m ? m[2] : v;
  if (/[\r\n]/.test(v) || !isMailAddress(addr) || /["<>]/.test(name)) {
    return null;
  }
  return { name, address: addr };
}

// The settings of Y3, or null when they are missing or invalid: then nothing is sent and the caller reports that
// the email did not go out (F2). Port 465 is TLS from the start; any other port must upgrade with STARTTLS,
// except on the loopback address of the local Mailpit. Authentication only when SMTP_USER is set.
export function smtpConfig(env: Record<string, string | undefined>): SmtpConfig | null {
  const host = (env.SMTP_HOST ?? "").trim();
  const portText = (env.SMTP_PORT ?? "").trim();
  const user = env.SMTP_USER ?? "";
  const pass = env.SMTP_PASSWORD ?? "";
  const from = parseFrom(env.SMTP_FROM ?? "");
  if (!host || /\s/.test(host) || !/^[0-9]{1,5}$/.test(portText) || !from || (!user && pass !== "")) {
    return null;
  }
  const port = Number(portText);
  if (port < 1 || port > 65535) {
    return null;
  }
  const secure = port === 465;
  return {
    host,
    port,
    secure,
    requireTLS: !secure && !LOOPBACK.has(host),
    auth: user ? { user, pass } : null,
    from,
  };
}
