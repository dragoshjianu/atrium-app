// Forms of the /client/sites area (docs/app.md, E1, E8, L2, L3).

import { z } from "zod";

import { emailAddress, requiredText, V } from "./fields";
import { ADDRESS_MAX, NAME_MAX } from "./limits";
import { TIME_ZONES } from "./time-zones";

const ZONES: ReadonlySet<string> = new Set(TIME_ZONES);

// A time zone from the list of the form; the trigger on sites checks pg_timezone_names as well.
export const timeZone = z
  .string({ error: V.required })
  .min(1, { error: V.required })
  .refine((value) => ZONES.has(value), { error: V.timeZone });

// The fields of a site (sites_insert, sites_update).
export const siteSchema = z.object({
  name: requiredText(NAME_MAX),
  address: requiredText(ADDRESS_MAX),
  timeZone,
});
export const SITE_FIELDS = ["name", "address", "timeZone"] as const;

// A new site with the emails of its reception and security accounts (E8): two different addresses.
export const newSiteSchema = siteSchema
  .extend({ receptionEmail: emailAddress, securityEmail: emailAddress })
  .refine((site) => site.receptionEmail !== site.securityEmail, {
    path: ["securityEmail"],
    error: V.sameEmail,
  });
export const NEW_SITE_FIELDS = [...SITE_FIELDS, "receptionEmail", "securityEmail"] as const;

// The invitation of a missing reception or security account of an incomplete site (E8).
export const sharedInviteSchema = z.object({ email: emailAddress });
export const SHARED_INVITE_FIELDS = ["email"] as const;
