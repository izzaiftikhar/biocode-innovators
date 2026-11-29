import { createClient } from "@supabase/supabase-js";

/** Server-only client. Uses the service role key, so never import this in client components. */
export function createServerSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase env vars are not set");

  return createClient(url, key, {
    auth: { persistSession: false },
    global: {
      // Next.js 14 caches fetch() by default; always read fresh data.
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
}