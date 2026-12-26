import type { AttendanceStatus, RegistrationMode } from "@/lib/types"

/**
 * Signing up and arriving are two different moments, and a row's first time is
 * one or the other depending on the event. A parent who asks when their child
 * got to the retreat mustn't be told a time from two weeks before it.
 */
export interface Times {
  status: AttendanceStatus
  madeAt: string | null
  attendedAt: string | null
}

/** When they signed up. Null at an ordinary event, where people just turn up. */
export function signedUpAt({ status, madeAt }: Times, mode: RegistrationMode): string | null {
  return mode === "retreat" || status === "registered" ? madeAt : null
}

/** When they arrived. Null if they haven't, or if nobody wrote down when. */
export function arrivedAt({ status, madeAt, attendedAt }: Times, mode: RegistrationMode): string | null {
  if (status !== "attended") return null
  return attendedAt ?? (mode === "checkin" ? madeAt : null)
}

/** What the screens call it, and the downloaded list too. */
export function statusWord(status: AttendanceStatus, mode: RegistrationMode): string {
  if (status === "attended") return "Came"
  return mode === "retreat" ? "Signed up" : "Coming"
}
