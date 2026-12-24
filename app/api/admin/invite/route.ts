import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import { logAction } from "@/lib/leader-log"
import { ageOn } from "@/lib/manila"
import { UNSET_PIN } from "@/lib/pin"
import { randomPin } from "@/lib/pin-server"
import { fullName } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { cleanMemberInput, isEmail } from "@/lib/validate"

/**
 * Give someone a leader sign-in. Admin, with a recent PIN.
 *
 * If the email already belongs to someone, it says who (409 EXISTS) and changes
 * nothing until the admin confirms. It used to overwrite their PIN and hand
 * them the console without a word, so one wrong autocomplete could give a
 * fifteen-year-old every member's address.
 *
 * POST { email, role, firstName?, lastName?, confirm? }
 *   -> { ok, email, role, pin }   pin is null when they keep the one they have
 */
export async function POST(request: Request) {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  const role = body.role
  if (!isEmail(email)) return NextResponse.json({ error: "Check the email address." }, { status: 400 })
  if (role !== "admin" && role !== "core") return NextResponse.json({ error: "Pick core leader or admin." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const { data: existing, error: readError } = await supabase
    .from("members")
    .select("id, first_name, last_name, birthdate, pin, is_admin, is_youth_ya_core")
    .eq("email", email)
    .maybeSingle()
  if (readError) {
    console.error("invite read error:", readError.message)
    return NextResponse.json({ error: "Couldn't do that just now. Please try again." }, { status: 500 })
  }

  const flags = role === "admin" ? { is_admin: true, is_youth_ya_core: true } : { is_youth_ya_core: true }
  let pin: string | null = null
  let memberId: string

  if (existing) {
    const already = role === "admin" ? existing.is_admin : existing.is_admin || existing.is_youth_ya_core
    if (already) {
      return NextResponse.json(
        { error: `${fullName(existing)} already has this access.`, code: "HAS_ACCESS", memberId: existing.id },
        { status: 409 },
      )
    }
    if (body.confirm !== true) {
      return NextResponse.json(
        {
          error: "That email belongs to someone already on file.",
          code: "EXISTS",
          person: { name: fullName(existing), age: ageOn(existing.birthdate as string | null) },
        },
        { status: 409 },
      )
    }
    // They keep the PIN they chose. Only someone who never chose one gets a new one.
    if (existing.pin === UNSET_PIN) pin = randomPin(6)
    memberId = existing.id as string
    const { error } = await supabase.from("members").update({ ...flags, ...(pin ? { pin } : {}) }).eq("id", memberId)
    if (error) {
      console.error("invite update error:", error.message)
      return NextResponse.json({ error: "Couldn't do that just now. Please try again." }, { status: 500 })
    }
  } else {
    const { values, problem } = cleanMemberInput(
      { first_name: body.firstName, last_name: body.lastName },
      ["first_name", "last_name"],
    )
    if (problem || !values.first_name || !values.last_name) {
      return NextResponse.json({ error: "Type their first and last name." }, { status: 400 })
    }
    pin = randomPin(6)
    const { data, error } = await supabase
      .from("members")
      .insert({ email, first_name: values.first_name, last_name: values.last_name, pin, ...flags })
      .select("id")
      .single()
    if (error) {
      console.error("invite insert error:", error.message)
      return NextResponse.json({ error: "Couldn't do that just now. Please try again." }, { status: 500 })
    }
    memberId = data.id as string
  }

  await logAction(guard.session, "invite_leader", { subjectId: memberId })
  return NextResponse.json({ ok: true, email, role, pin }, { headers: { "Cache-Control": "no-store, private" } })
}
