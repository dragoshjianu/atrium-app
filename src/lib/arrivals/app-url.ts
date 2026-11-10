// APP_URL, the server-only origin of the links in the emails (docs/app.md, J9). Pure, so that Vitest covers it.

// The origin of an http or https URL with no path, query, fragment or credentials (a trailing `/` is accepted), or
// null: missing or invalid, the email to the host counts as not sent (J9, Y3).
export function appOrigin(value: string | undefined): string | null {
  if (value === undefined || value.trim() !== value || value === "") return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") return null;
  if (url.pathname !== "/" || value.endsWith("?") || value.endsWith("#")) return null;
  return url.origin;
}

// The link of the email to the host: his approvals (J9, J12).
export function approvalsLink(env: { APP_URL?: string }): string | null {
  const origin = appOrigin(env.APP_URL);
  return origin === null ? null : `${origin}/approvals`;
}
