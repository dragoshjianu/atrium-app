import { getRequestConfig } from "next-intl/server";

// One locale for now (docs/app.md, C3): `en`, no locale prefix in URLs. The supported languages,
// the locale per user and per visitor stay open (BACKLOG.md, open question 8).
export const DEFAULT_LOCALE = "en";

export default getRequestConfig(async () => ({
  locale: DEFAULT_LOCALE,
  messages: (await import(`../messages/${DEFAULT_LOCALE}.json`)).default,
}));
