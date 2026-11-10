import { getTranslations } from "next-intl/server";

import { safeNext } from "@/lib/auth/next";

import { signIn } from "./actions";

const ERRORS = ["missing", "failed", "link"] as const;
type SignInError = (typeof ERRORS)[number];

function asError(value: string | string[] | undefined): SignInError | null {
  return ERRORS.find((e) => e === value) ?? null;
}

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const t = await getTranslations("signIn");
  const params = await searchParams;
  const error = asError(params.error);
  const next = safeNext(params.next);
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form action={signIn} className="flex w-full max-w-sm flex-col gap-4 rounded-lg border p-6">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        {error !== null && (
          <p role="alert" className="text-sm text-destructive">
            {t(`errors.${error}`)}
          </p>
        )}
        {next !== "/" && <input type="hidden" name="next" value={next} />}
        <label className="flex flex-col gap-1 text-sm">
          {t("email")}
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="rounded-md border border-input px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("password")}
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="rounded-md border border-input px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <button
          type="submit"
          className="rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {t("submit")}
        </button>
      </form>
    </main>
  );
}
