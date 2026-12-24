import { createClient } from "@supabase/supabase-js"

/**
 * The database, for server code only. It uses the service role, which row
 * level security doesn't apply to, so every route that calls this has to decide
 * for itself who may ask.
 */
export function createRouteHandlerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  // It used to fall back to the public key, which the database refuses, and
  // every page then blamed the signal.
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set")
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
