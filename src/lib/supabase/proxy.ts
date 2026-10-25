import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { accessRedirect } from "@/lib/auth/redirect";

import type { Database } from "./database.types";
import { supabaseEnv } from "./env";

// Runs from src/proxy.ts on every matched request: refreshes the session cookies and redirects by
// accessRedirect(). It authorizes nothing else; RLS in the database is the enforcement.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = supabaseEnv();
  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Nothing may run between createServerClient and getClaims (Supabase SSR guide).
  const { data } = await supabase.auth.getClaims();

  const target = accessRedirect(
    request.nextUrl.pathname,
    Boolean(data?.claims),
    process.env.NODE_ENV === "production",
  );
  if (target === null) {
    return response;
  }
  const destination = request.nextUrl.clone();
  destination.pathname = target;
  destination.search = "";
  const redirect = NextResponse.redirect(destination);
  // Keep the cookies and cache headers of a refresh that happened in this request.
  for (const cookie of response.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  const cacheControl = response.headers.get("cache-control");
  if (cacheControl !== null) {
    redirect.headers.set("cache-control", cacheControl);
  }
  return redirect;
}
