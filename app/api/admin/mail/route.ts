import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import { MailFailure, mailStatus, sendMail, type MailTrouble } from "@/lib/mail"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { throttle, tooMany } from "@/lib/throttle"

/**
 * Whether leaders can get a code by email, and a way to try it. For Admin tools:
 * admins only, with a recent PIN.
 *
 * GET   -> MailStatus
 * POST  send a test to the admin's own email -> { to }
 */
export async function GET() {
  const guard = await requireFreshPin("admin")
  return guard.ok ? NextResponse.json(mailStatus()) : guard.response
}

/** What to do about it, for someone who only knows Vercel from the update guide. */
const TROUBLE: Record<MailTrouble, string> = {
  password:
    "The mail server doesn't accept the app password. That happens when somebody changes the password of that Gmail. Make a new app password, put it in Vercel, and deploy again.",
  silent: "The mail server didn't answer. Wait a few minutes, then try again.",
  limit: "Google wants this Gmail to wait: too many emails, or too many sign-ins. Try again tomorrow.",
  other: "The mail server refused this email for a reason we don't know. Whoever looks after the app can read it in Vercel, under Logs.",
}

export async function POST() {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response
  const { memberId, email } = guard.session
  if (!mailStatus().on) return NextResponse.json({ error: "Email isn't set up on this server yet." }, { status: 409 })

  const allowed = await throttle(createRouteHandlerClient(), { scope: "mail-test", id: memberId, limit: 10, windowSeconds: 30 * 60 })
  if (!allowed.ok) return tooMany(allowed, "tests")

  try {
    await sendMail({
      to: email,
      subject: "Codes by email are working",
      text: "This is the test from Admin tools. Leaders can sign in with a code now.",
      html: "<p>This is the test from Admin tools. Leaders can sign in with a code now.</p>",
    })
  } catch (error) {
    if (!(error instanceof MailFailure)) throw error
    return NextResponse.json({ error: TROUBLE[error.trouble] }, { status: 502 })
  }
  return NextResponse.json({ to: email })
}
