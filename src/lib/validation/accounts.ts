// Forms of the /client/accounts and /site/accounts areas (docs/app.md, E1, E2, L2, L3, Q2, Q3, T4, T5).

import { z } from "zod";

import { checkbox, emailAddress, requiredText, rowId, V } from "./fields";
import { NAME_MAX } from "./limits";

// The value of the "no site" choice in the site select of a new account.
export const NO_SITE = "none";

type Roles = { isResponsible: boolean; isHost: boolean; isHse: boolean };

const roles = { isResponsible: checkbox, isHost: checkbox, isHse: checkbox };
const ROLE_FIELDS = ["isResponsible", "isHost", "isHse"] as const;

function hasRole(r: Roles): boolean {
  return r.isResponsible || r.isHost || r.isHse;
}

// A site of the select, or NO_SITE (null).
const siteChoice = z
  .string({ error: V.required })
  .refine((value) => value === NO_SITE || rowId.safeParse(value).success, { error: V.invalid })
  .transform((value) => (value === NO_SITE ? null : value));

// A new individual account (create_individual_account). The database checks the same: an account that is not
// a client-admin belongs to a site (N2, 23514), site roles need a site (22023), a member has a role (CHECK).
export const newAccountSchema = z
  .object({
    displayName: requiredText(NAME_MAX),
    email: emailAddress,
    isClientAdmin: checkbox,
    siteId: siteChoice,
    ...roles,
  })
  .superRefine((account, ctx) => {
    if (account.siteId === null) {
      if (hasRole(account)) {
        ctx.addIssue({ code: "custom", path: ["roles"], message: V.rolesNeedSite });
      } else if (!account.isClientAdmin) {
        ctx.addIssue({ code: "custom", path: ["siteId"], message: V.siteRequired });
      }
    } else if (!hasRole(account)) {
      ctx.addIssue({ code: "custom", path: ["roles"], message: V.roleRequired });
    }
  });
export const NEW_ACCOUNT_FIELDS = ["displayName", "email", "isClientAdmin", "siteId", ...ROLE_FIELDS] as const;

// The display name of an account (users_update).
export const accountNameSchema = z.object({ displayName: requiredText(NAME_MAX) });
export const ACCOUNT_NAME_FIELDS = ["displayName"] as const;

// The client-admin flag of another individual account (users_update; Q3: never one's own).
export const clientAdminSchema = z.object({ isClientAdmin: checkbox });
export const CLIENT_ADMIN_FIELDS = ["isClientAdmin"] as const;

// The roles of an account on its site (site_members_update): at least one.
export const siteRolesSchema = z
  .object(roles)
  .refine(hasRole, { path: ["roles"], error: V.roleRequired });
export const SITE_ROLES_FIELDS = ROLE_FIELDS;

// A site with roles for an individual account that has none (site_members_insert, Q2): once, since the site of
// a member cannot be changed or removed from the app.
export const assignSiteSchema = z
  .object({
    siteId: z
      .string({ error: V.required })
      .min(1, { error: V.required })
      .pipe(rowId),
    ...roles,
  })
  .refine(hasRole, { path: ["roles"], error: V.roleRequired });
export const ASSIGN_SITE_FIELDS = ["siteId", ...ROLE_FIELDS] as const;

// The roles a site-responsible gives on his own site (N3, T4, T5): host and HSE, at least one; never
// responsible, never client-admin.
const memberRoles = { isHost: checkbox, isHse: checkbox };
const MEMBER_ROLE_FIELDS = ["isHost", "isHse"] as const;

function hasMemberRole(r: { isHost: boolean; isHse: boolean }): boolean {
  return r.isHost || r.isHse;
}

// A new individual account of the site-responsible's own site (create_individual_account, T4).
export const siteAccountSchema = z
  .object({ displayName: requiredText(NAME_MAX), email: emailAddress, ...memberRoles })
  .refine(hasMemberRole, { path: ["roles"], error: V.roleRequired });
export const SITE_ACCOUNT_FIELDS = ["displayName", "email", ...MEMBER_ROLE_FIELDS] as const;

// The roles of an account of the site-responsible's own site (site_members_update, T5).
export const memberRolesSchema = z.object(memberRoles).refine(hasMemberRole, { path: ["roles"], error: V.roleRequired });
export const MEMBER_ROLES_FIELDS = MEMBER_ROLE_FIELDS;
