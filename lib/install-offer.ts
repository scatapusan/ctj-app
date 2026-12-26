import { cookies } from "next/headers"

/**
 * Whether the front page may still offer to put the app on this phone. A cookie
 * from the server and not the phone's own storage: Safari empties that after a
 * week, and then "Not now" would have meant "ask me again next month".
 */
const COOKIE = "ctj_app"
const HALF_A_YEAR = 60 * 60 * 24 * 182

export const mayOffer = async () => !(await cookies()).get(COOKIE)

export async function stopOffering() {
  ;(await cookies()).set(COOKIE, "asked", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: HALF_A_YEAR })
}
