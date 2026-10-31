import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

import { isMailAddress, SMTP_TIMEOUTS, smtpConfig, type SmtpConfig } from "./config";

// The one SMTP adapter of the app (docs/app.md F2, Y1 to Y3): the Mailpit of the local stack, the SMTP of Resend on
// atrium-dev. A message caused by a user action is sent by the server action after its database write; sendMail
// never throws, and false means that the email did not go out, which the interface says (F2).
export type MailMessage = { to: string; subject: string; text: string };

let cached: { key: string; transporter: Transporter } | null = null;

function transporterFor(config: SmtpConfig): Transporter {
  const key = [config.host, config.port, config.auth?.user ?? ""].join("|");
  if (cached?.key !== key) {
    cached = {
      key,
      transporter: nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        requireTLS: config.requireTLS,
        ...(config.auth ? { auth: config.auth } : {}),
        ...SMTP_TIMEOUTS,
      }),
    };
  }
  return cached.transporter;
}

// Plain text only (Y12). The recipient is one checked address, passed to nodemailer as an object, never as a string
// it would parse (Y2); a subject with a line break is refused.
export async function sendMail(message: MailMessage): Promise<boolean> {
  const config = smtpConfig(process.env);
  if (!config) {
    console.error("smtp: not configured (SMTP_HOST, SMTP_PORT, SMTP_FROM)");
    return false;
  }
  if (!isMailAddress(message.to) || /[\r\n]/.test(message.subject)) {
    console.error("smtp: message refused before sending");
    return false;
  }
  try {
    await transporterFor(config).sendMail({
      from: config.from,
      to: { name: "", address: message.to },
      subject: message.subject,
      text: message.text,
    });
    return true;
  } catch (error) {
    // the code only (ECONNECTION, EAUTH, ...): the message of an SMTP error can hold the recipient's address
    const code = error instanceof Error && "code" in error ? String(error.code) : "unknown";
    console.error("smtp: send failed", code);
    return false;
  }
}
