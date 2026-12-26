import { createClient } from "@supabase/supabase-js"

const URL_NAME = "NEXT_PUBLIC_SUPABASE_URL"

/**
 * The database, for server code only. It uses the service role, which row
 * level security doesn't apply to, so every route that calls this has to decide
 * for itself who may ask.
 */
export function createRouteHandlerClient() {
  // Looked up by name, or the build would write today's address into the code. The demo
  // of a build made beside a real .env.local would then ask the real project.
  const url = process.env[URL_NAME]
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  // It used to fall back to the public key, which the database refuses, and
  // every page then blamed the signal.
  if (!url || !key) throw new Error(`${URL_NAME} or SUPABASE_SERVICE_ROLE_KEY is not set`)
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
