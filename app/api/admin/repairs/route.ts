import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireFreshPin } from "@/lib/admin-auth"
import type { PhotosBroughtOver, RepairsResponse } from "@/lib/api-types"
import { isSheetsConfigured } from "@/lib/google-sheets"
import { isBubbleFile, isImported, isUntouched } from "@/lib/imported"
import { addDays, longDay } from "@/lib/manila"
import { generatePhotoPath, PHOTO_BUCKET, sniffPhotoType } from "@/lib/photos"
import { fullName } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"

/**
 * Two leftovers from moving off the old Bubble app. Admin, with a recent PIN.
 *
 * BIRTHDAYS. Imported ones are probably a day early (see lib/imported.ts). Only
 * someone who knows a few of these people can say, so it asks.
 *
 * PHOTOS. Imported profile pictures are still public links to Bubble. Anyone
 * with a link can open one, deleting the member doesn't delete it, and they
 * vanish if that account is ever closed. This copies them into our own private
 * storage. Only Bubble can delete the ones over there.
 *
 * GET                                       what is left to do
 * POST { action: "birthdays", late: { id: birthdate as shown } }
 *                                           these are a day early; the rest are right
 *      { action: "photos" }
 */

/** Ours are held to what a phone can send through Vercel. These come straight from Bubble, and some are bigger. */
const MAX_OLD_PHOTO_BYTES = 15 * 1024 * 1024

interface Imported {
  id: string
  first_name: string
  last_name: string
  birthdate: string
  privacy_consent_at: string | null
  created_at: string
  updated_at: string
}

/** Everyone the import brought over who has a birthday. */
async function importedPeople(supabase: SupabaseClient): Promise<Imported[]> {
  const { data, error } = await supabase
    .from("members")
    .select("id, first_name, last_name, birthdate, privacy_consent_at, created_at, updated_at")
    .not("birthdate", "is", null)
    .order("first_name")
    .limit(1000)
    .returns<Imported[]>()
  if (error) throw new Error(error.message)
  return (data ?? []).filter(isImported)
}

interface OnBubble {
  id: string
  first_name: string
  last_name: string
  photo_url: string
}

async function bubblePhotos(supabase: SupabaseClient): Promise<OnBubble[]> {
  const { data, error } = await supabase
    .from("members")
    .select("id, first_name, last_name, photo_url")
    .like("photo_url", "http%")
    .order("first_name")
    .limit(1000)
    .returns<OnBubble[]>()
  if (error) throw new Error(error.message)
  return (data ?? []).filter((member) => isBubbleFile(member.photo_url))
}

export async function GET() {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response
  const supabase = createRouteHandlerClient()
  try {
    const [people, photos] = await Promise.all([importedPeople(supabase), bubblePhotos(supabase)])
    const undecided = people.filter(isUntouched).length
    const response: RepairsResponse = {
      birthdays: {
        count: undecided,
        // Once they've been dealt with there is nothing left to show: from then
        // on, a changed date is one somebody meant.
        people: undecided === 0 ? [] : people.map((person) => ({
          memberId: person.id,
          name: fullName(person),
          birthdate: person.birthdate.slice(0, 10),
          stored: longDay(person.birthdate),
          probably: longDay(addDays(person.birthdate.slice(0, 10), 1)),
          edited: !isUntouched(person),
        })),
      },
      photos: { count: photos.length },
      sheet: isSheetsConfigured(),
    }
    return NextResponse.json(response, { headers: { "Cache-Control": "no-store, private" } })
  } catch (error) {
    console.error("repairs read error:", error)
    return NextResponse.json({ error: "Couldn't load this. Please try again." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response
  const body = (await request.json().catch(() => ({}))) as { action?: unknown; late?: unknown }
  const supabase = createRouteHandlerClient()

  try {
    if (body.action === "birthdays") {
      const late = (body.late ?? {}) as Record<string, unknown>
      /** Moved only from the date the admin was looking at. Sent twice, the second finds it changed. */
      const isLate = (person: Imported) => late[person.id] === person.birthdate.slice(0, 10)
      // Everyone untouched is settled either way. Someone edited since is
      // changed only if they were picked by hand.
      const people = (await importedPeople(supabase)).filter((person) => isUntouched(person) || isLate(person))

      // The ones that are right go first, all at once. If this stops partway,
      // none of them is offered again as probably wrong.
      const right = people.filter((person) => !isLate(person)).map((person) => person.id)
      if (right.length > 0) {
        const { error } = await supabase.from("members").update({ updated_at: new Date().toISOString() }).in("id", right)
        if (error) throw new Error(error.message)
      }

      let moved = 0
      for (const person of people.filter(isLate)) {
        const { data, error } = await supabase
          .from("members")
          .update({ birthdate: addDays(person.birthdate.slice(0, 10), 1), updated_at: new Date().toISOString() })
          .eq("id", person.id)
          // Unchanged since we read it: if this runs in two tabs, only one wins.
          .eq("updated_at", person.updated_at)
          .select("id")
          .maybeSingle()
        if (error) throw new Error(error.message)
        if (data) moved++
      }
      return NextResponse.json({ ok: true, moved })
    }

    if (body.action === "photos") {
      const result: PhotosBroughtOver = { done: 0, failed: [] }
      for (const member of await bubblePhotos(supabase)) {
        try {
          const response = await fetch(member.photo_url, { signal: AbortSignal.timeout(10_000), redirect: "error" })
          const bytes = new Uint8Array(await response.arrayBuffer())
          const type = response.ok && bytes.length <= MAX_OLD_PHOTO_BYTES ? sniffPhotoType(bytes) : null
          if (!type) throw new Error(`not a usable photo (${response.status}, ${bytes.length} bytes)`)
          const path = generatePhotoPath("profile", type)
          const { error: uploadError } = await supabase.storage
            .from(PHOTO_BUCKET)
            .upload(path, bytes, { contentType: type, upsert: false })
          if (uploadError) throw new Error(uploadError.message)
          const { error } = await supabase
            .from("members")
            .update({ photo_url: path })
            .eq("id", member.id)
            .eq("photo_url", member.photo_url)
          if (error) throw new Error(error.message)
          result.done++
        } catch (error) {
          console.error("photo copy failed:", member.id, error)
          result.failed.push({ memberId: member.id, name: fullName(member) })
        }
      }
      return NextResponse.json(result)
    }
  } catch (error) {
    console.error("repair error:", error)
    return NextResponse.json({ error: "That stopped partway. It's safe to run it again." }, { status: 500 })
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 })
}
