import { canSendMail, checkMail } from "@/lib/mail"
import { UNSET_PIN } from "@/lib/pin"
import { randomPin } from "@/lib/pin-server"

/**
 * What someone starts with when they become a leader. `toPassOn` is for the
 * admin to give them. Where codes get through by email there isn't one: they
 * come in with a code, and choose a PIN themselves.
 *
 * That it's set up isn't enough. Somebody may have changed the password of that
 * Gmail since, and with no code and no PIN they couldn't even open their own
 * page. So the mail server is asked, which can take a few seconds.
 *
 * Either way the one they had stops working. It only opened their own page, so
 * they may have told a friend. A friend may even have chosen it for them:
 * somebody's birthday and the end of their number are enough for that. This one
 * opens everybody's page.
 */
export async function pinForNewLeader(): Promise<{ toPassOn: string | null; pin: string }> {
  const codesGetThrough = canSendMail() && (await checkMail().then(() => true, () => false))
  const toPassOn = codesGetThrough ? null : randomPin(6)
  return { toPassOn, pin: toPassOn ?? UNSET_PIN }
}
