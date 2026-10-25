import type messages from "./messages/en.json";

// Typed message keys: a key missing from the catalog fails the type check.
declare module "next-intl" {
  interface AppConfig {
    Messages: typeof messages;
  }
}
