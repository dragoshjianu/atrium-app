// Forms of the /platform/clients area (docs/app.md, L2, L3).

import { z } from "zod";

import { emailAddress, requiredText } from "./fields";
import { NAME_MAX } from "./limits";

// A new client with its first client-admin (create_client, E7).
export const newClientSchema = z.object({
  name: requiredText(NAME_MAX),
  adminDisplayName: requiredText(NAME_MAX),
  adminEmail: emailAddress,
});
export const NEW_CLIENT_FIELDS = ["name", "adminDisplayName", "adminEmail"] as const;

// The rename of a client by a platform admin (clients_update).
export const renameClientSchema = z.object({ name: requiredText(NAME_MAX) });
export const RENAME_CLIENT_FIELDS = ["name"] as const;

// One more client-admin of an existing client (create_individual_account, no site).
export const inviteClientAdminSchema = z.object({
  displayName: requiredText(NAME_MAX),
  email: emailAddress,
});
export const INVITE_CLIENT_ADMIN_FIELDS = ["displayName", "email"] as const;
