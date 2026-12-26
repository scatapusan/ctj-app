import { isEmail } from "@/lib/validate"

/**
 * "A code went to this email a moment ago", for the page that asked for it.
 *
 * Phones throw a page away while its leader is in the Gmail app. When it loads
 * again, this is how it knows to show the box for the code. It's a cookie
 * because it goes by itself when the code stops working, and because Messenger's
 * own browser keeps a cookie where it loses the rest. The page can read it, so
 * there's nothing in it but what was typed there.
 */
export const SENT_COOKIE = "ctj_code_sent"
export const SENT_PATH = "/admin"

/** Sooner than this, another code would only cross with the first one. */
const WAIT_SECONDS = 30

export interface CodeSent {
  email: string
  /** Seconds until another can be sent. */
  wait: number
}

export const justSent = (email: string): CodeSent => ({ email, wait: WAIT_SECONDS })

const now = () => Math.floor(Date.now() / 1000)

/** What goes in the cookie. */
export const sentTo = (email: string) => `${now()} ${email}`

export function readSent(value: string | undefined): CodeSent | null {
  const [, at, email = ""] = value?.match(/^(\d+) (.+)$/) ?? []
  if (!isEmail(email)) return null
  // Never less than no time ago: a phone's own clock may be behind.
  const ago = Math.max(0, now() - Number(at))
  return { email, wait: Math.max(0, WAIT_SECONDS - ago) }
}

/** What this browser is waiting for, if anything. */
export function codeSentHere(): CodeSent | null {
  const found = document.cookie.split("; ").find((cookie) => cookie.startsWith(`${SENT_COOKIE}=`))
  return readSent(found && decodeURIComponent(found.slice(SENT_COOKIE.length + 1)))
}

export function forgetCodeSent(): void {
  document.cookie = `${SENT_COOKIE}=; path=${SENT_PATH}; max-age=0`
}
