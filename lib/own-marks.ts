import { cookies } from "next/headers"
import { seal, unseal } from "@/lib/admin-session"

/**
 * The check-ins made in this browser before the doors open.
 *
 * "I'm here already", tapped at home, can be taken back. But whoever knows a
 * friend's email can look them up from anywhere, and must not be able to take
 * somebody off the list who really is there. So only the browser that made a
 * mark can take it back, and only that very mark: a leader's own, or a later
 * one, isn't it.
 */
const COOKIE = "ctj_marks"
const MOST = 8

/** Whose mark it is, at which event, and when it was made. */
const keyOf = (eventId: string, memberId: string, at: string) => [eventId, memberId, new Date(at).getTime()].join()

async function read(): Promise<string[]> {
  const marks = unseal((await cookies()).get(COOKIE)?.value)?.marks
  return Array.isArray(marks) ? marks.filter((mark) => typeof mark === "string") : []
}

export async function noteOwnMarks(eventId: string, marks: { memberId: string; at: string }[]): Promise<void> {
  if (marks.length === 0) return
  // Without the server's secret nothing can be signed, and checking in goes on all the same.
  if (!process.env.ADMIN_SESSION_SECRET) return
  const all = [...marks.map(({ memberId, at }) => keyOf(eventId, memberId, at)), ...(await read())].slice(0, MOST)
  const store = await cookies()
  store.set(COOKIE, seal({ marks: all }), {
    httpOnly: true,
    // Not "strict": from a link in the group chat, the page would come without "I'm not there yet".
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 24 * 60 * 60,
  })
}

export async function isOwnMark(eventId: string, memberId: string, at: string): Promise<boolean> {
  return (await read()).includes(keyOf(eventId, memberId, at))
}
