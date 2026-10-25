// The two public values of the Supabase project (.env.example). NEXT_PUBLIC_ variables are
// referenced literally so that Next.js can inline them in browser code.
export function supabaseEnv(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set (.env.local)",
    );
  }
  return { url, publishableKey };
}
