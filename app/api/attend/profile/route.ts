import { NextResponse } from "next/server"
import { afterResponse } from "@/lib/after-response"
import type { MyCircle } from "@/lib/api-types"
import { pushMemberToSheets } from "@/lib/attend-sheets"
import { came } from "@/lib/insights"
import { manilaDay } from "@/lib/manila"
import { circleOf, loadEverything } from "@/lib/my-circle"
import { pinGate } from "@/lib/pin-gate"
import { removePhotos, signPhoto, toUploadedPhotoPath } from "@/lib/photos"
import { MEMBER_COLUMNS } from "@/lib/supabase"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import type { Member } from "@/lib/types"
import { cleanMemberInput, isUuid } from "@/lib/validate"

/**
 * A member's own profile, behind their own PIN.
 *
 * POST { memberId, pin }          -> { member, events, circle }
 * PUT  { memberId, pin, member }  -> { member }
 */

const NO_STORE = { headers: { "Cache-Control": "no-store, private" } }

/**
 * What someone may change about themselves. Not here, so a profile edit can
 * never grant access or rewrite the ministry's record: email, PIN, the leader
 * flags, and the seminars (leaders record those now).
 */
const EDITABLE = [
  "first_name",
  "middle_name",
  "last_name",
  "nickname",
  "gender",
  "birthdate",
  "contact_number",
  "facebook_link",
  "address",
  "occupation",
  "father_name",
  "mother_name",
  "emergency_contact_name",
  "emergency_contact_number",
  "discipler_name",
  "disciples",
  "prospect_disciples",
  "lifeline_leader",
  "lifeline_co_leaders",
  "lifeline_members",
  "ministry_involvements",
] as const

type Client = ReturnType<typeof createRouteHandlerClient>

async function forDisplay(supabase: Client, member: Member) {
  return { ...member, photo_path: member.photo_url, photo_url: await signPhoto(supabase, member.photo_url) }
}

async function read(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const memberId = isUuid(body.memberId) ? body.memberId : null
  const pin = typeof body.pin === "string" ? body.pin : ""
  return { body, memberId, pin }
}

/**
 * Their Lifeline and who they walk with. Null until that update has run. When it
 * can't be read the rest of the page still opens, and says that this didn't.
 */
async function readCircle(supabase: Client, memberId: string): Promise<{ circle: MyCircle | null; circleFailed?: true }> {
  try {
    return { circle: circleOf(memberId, await loadEverything(supabase)) }
  } catch (error) {
    console.error("circle read error:", error)
    return { circle: null, circleFailed: true }
  }
}

export async function POST(request: Request) {
  const { memberId, pin } = await read(request)
  if (!memberId || !pin) return NextResponse.json({ error: "Type your PIN." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const refused = await pinGate(supabase, request, memberId, pin)
  if (refused) return refused

  const [{ data: member, error }, { data: rows, error: rowsError }, { data: events, error: eventsError }, circle] = await Promise.all([
    supabase.from("members").select(MEMBER_COLUMNS).eq("id", memberId).maybeSingle<Member>(),
    supabase.from("attendance").select("event_id, status").eq("member_id", memberId),
    supabase.from("events").select("id, name, event_date"),
    readCircle(supabase, memberId),
  ])
  if (error || rowsError || eventsError) {
    console.error("profile read error:", (error ?? rowsError ?? eventsError)!.message)
    return NextResponse.json({ error: "Couldn't open your profile. Please try again." }, { status: 500 })
  }
  if (!member) return NextResponse.json({ error: "We couldn't find your profile." }, { status: 404 })

  const eventById = new Map((events ?? []).map((event) => [event.id as string, event]))
  const attended = (rows ?? [])
    .filter((row) => came(row as { status?: string | null }) && eventById.has(row.event_id as string))
    .map((row) => {
      const event = eventById.get(row.event_id as string)!
      return { id: event.id as string, name: event.name as string, day: String(event.event_date).slice(0, 10) }
    })
    .sort((a, b) => a.day.localeCompare(b.day))
  // With the day it is: the page may have been open since yesterday.
  return NextResponse.json({ ok: true, today: manilaDay(), member: await forDisplay(supabase, member), events: attended, ...circle }, NO_STORE)
}

export async function PUT(request: Request) {
  const { body, memberId, pin } = await read(request)
  if (!memberId || !pin) return NextResponse.json({ error: "Type your PIN." }, { status: 400 })
  const input = (body.member ?? {}) as Record<string, unknown>
  const { values, problem } = cleanMemberInput(input, EDITABLE)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const refused = await pinGate(supabase, request, memberId, pin)
  if (refused) return refused

  const { data: before, error: readError } = await supabase.from("members").select("photo_url").eq("id", memberId).maybeSingle()
  if (readError) {
    console.error("profile save read error:", readError.message)
    return NextResponse.json({ error: "Couldn't save your changes. Please try again." }, { status: 500 })
  }
  const oldPhoto = (before?.photo_url as string | null) ?? null

  // A new photo has to be one this app uploaded. Any other address would end up
  // as an image on a leader's screen, loaded from wherever a stranger chose.
  if (input.photo_url !== undefined && input.photo_url !== oldPhoto) {
    if (input.photo_url === null) values.photo_url = null
    else {
      const uploaded = toUploadedPhotoPath(input.photo_url)
      if (uploaded) values.photo_url = uploaded
    }
  }

  const { data: member, error } = await supabase
    .from("members")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", memberId)
    .select(MEMBER_COLUMNS)
    .single<Member>()
  if (error) {
    console.error("profile update error:", error.message)
    return NextResponse.json({ error: "Couldn't save your changes. Please try again." }, { status: 500 })
  }

  // When someone replaces or removes their picture, it should be gone.
  if ("photo_url" in values && oldPhoto !== member.photo_url) await removePhotos(supabase, [oldPhoto])
  afterResponse(() => pushMemberToSheets(member))
  return NextResponse.json({ ok: true, member: await forDisplay(supabase, member) }, NO_STORE)
}
