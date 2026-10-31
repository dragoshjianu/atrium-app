// The switches of "Modules and features" on /platform/clients/[clientId] (docs/app.md, W8 to W11). Pure, so that
// Vitest covers it.

import { z } from "zod";

import { CODE_PATTERN } from "./catalogs";
import { rowId, V } from "./fields";

// The code of a module or a feature: the CHECK of the registries (unit 3), with a bound the registries do not set.
export const REGISTRY_CODE_MAX = 63;

// The arguments a page binds to a switch action: the client, the registry code and the state asked for. They come
// from the server, and are checked again in the action.
export const switchSchema = z.object({
  clientId: rowId,
  code: z.string({ error: V.invalid }).max(REGISTRY_CODE_MAX, { error: V.invalid }).regex(CODE_PATTERN, { error: V.invalid }),
  active: z.boolean({ error: V.invalid }),
});

export type SwitchTarget = "module" | "feature";

export const SWITCH_DONE = ["moduleActivated", "moduleDeactivated", "featureActivated", "featureDeactivated"] as const;
export type SwitchDone = (typeof SWITCH_DONE)[number];

// The `?done=` key of the redirect after a switch (W11).
export function switchDone(target: SwitchTarget, active: boolean): SwitchDone {
  if (target === "module") {
    return active ? "moduleActivated" : "moduleDeactivated";
  }
  return active ? "featureActivated" : "featureDeactivated";
}
