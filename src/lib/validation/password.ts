// The /set-password form (docs/app.md, B1b, L6): at least 12 characters; GoTrue refuses more than 72.

import { z } from "zod";

import { V } from "./fields";
import { PASSWORD_MAX, PASSWORD_MIN } from "./limits";

export const setPasswordSchema = z
  .object({
    password: z
      .string({ error: V.required })
      .min(PASSWORD_MIN, { error: V.passwordTooShort })
      .max(PASSWORD_MAX, { error: V.passwordTooLong }),
    confirm: z.string({ error: V.required }),
  })
  .refine((d) => d.password === d.confirm, { error: V.passwordMismatch, path: ["confirm"] });
