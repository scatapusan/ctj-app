import { isPersonal } from "@/lib/bible/hurts"
import { LONGEST, newNumber, searchHref, typedCookie } from "@/lib/bible/typed"
import { understand } from "@/lib/bible/understand"

/**
 * The search box before our code has arrived. After that it never comes here
 * (components/public/bible/search-for.tsx). It's a POST, because the words of a
 * GET are in the address, and this is where we find out if they may be.
 */
export async function POST(request: Request) {
  const typed = (await request.formData().catch(() => null))?.get("q")
  const q = typeof typed === "string" ? typed.slice(0, LONGEST).trim() : ""
  const own = q && !understand(q) && isPersonal(q) ? newNumber() : undefined
  const headers = new Headers({ Location: q ? searchHref({ q, own }) : "/bible" })
  if (own) headers.set("Set-Cookie", typedCookie(own, q, process.env.NODE_ENV === "production"))
  return new Response(null, { status: 303, headers })
}
