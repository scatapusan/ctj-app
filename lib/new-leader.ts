import { canSendMail } from "@/lib/mail"
import { UNSET_PIN } from "@/lib/pin"
import { randomPin } from "@/lib/pin-server"

/**
 * What someone starts with when they become a leader. `toPassOn` is for the
 * admin to give them. Where codes go out by email there isn't one: they come in
 * with a code, and choose a PIN themselves.
 *
 * Either way the one they had stops working. It only opened their own page, so
 * they may have told a friend. A friend may even have chosen it for them:
 * somebody's birthday and the end of their number are enough for that. This one
 * opens everybody's page.
 */
export function pinForNewLeader(): { toPassOn: string | null; pin: string } {
  const toPassOn = canSendMail() ? null : randomPin(6)
  return { toPassOn, pin: toPassOn ?? UNSET_PIN }
}
