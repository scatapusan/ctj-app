import { headers } from "next/headers"
import { siteUrl } from "@/lib/site"

/**
 * The address to print on posters and put in messages. A poster stays on a wall
 * for months, so on Vercel it is always the real site, even when a leader opened
 * a preview copy. Anywhere else it is the address they are using.
 */
export async function publicOrigin(): Promise<string> {
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return siteUrl().origin
  const request = await headers()
  return `${request.get("x-forwarded-proto") ?? "http"}://${request.get("host")}`
}
