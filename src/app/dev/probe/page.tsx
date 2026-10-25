import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { createClient } from "@/lib/supabase/server";

// Dev-only Data API check (docs/app.md, C2): the same queries with the caller's JWT, or with none.
// Expected: `clients` returns the rows RLS lets the caller see (42501 without a session);
// `participant_access_tokens` returns 42501 for every caller.
export const dynamic = "force-dynamic";

type ProbeRow = { query: string; status: number; code: string | null; rows: string | null };

export default async function ProbePage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  const t = await getTranslations("probe");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  const clients = await supabase.from("clients").select("id, name").order("name");
  const tokens = await supabase.from("participant_access_tokens").select("*").limit(1);

  const results: ProbeRow[] = [
    {
      query: "clients",
      status: clients.status,
      code: clients.error?.code ?? null,
      rows: clients.data === null ? null : clients.data.map((c) => c.name).join(", ") || String(clients.data.length),
    },
    {
      query: "participant_access_tokens",
      status: tokens.status,
      code: tokens.error?.code ?? null,
      rows: tokens.data === null ? null : String(tokens.data.length),
    },
  ];

  return (
    <main className="flex flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-sm">
        {t("session")}: {data?.claims ? t("subject", { sub: data.claims.sub }) : t("anonymous")}
      </p>
      <table className="text-left text-sm">
        <thead>
          <tr>
            <th className="pr-6">{t("query")}</th>
            <th className="pr-6">{t("status")}</th>
            <th className="pr-6">{t("code")}</th>
            <th>{t("rows")}</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {results.map((r) => (
            <tr key={r.query}>
              <td className="pr-6">{r.query}</td>
              <td className="pr-6" data-probe-status={r.query}>
                {r.status}
              </td>
              <td className="pr-6" data-probe-code={r.query}>
                {r.code ?? t("none")}
              </td>
              <td>{r.rows ?? t("none")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
