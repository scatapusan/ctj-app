import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireFreshPin } from "@/lib/admin-auth"
import { logAction } from "@/lib/leader-log"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import type { LeaderPrayersResponse, Place, Reason } from "@/lib/prayer-types"
import { problemWith, tidy } from "@/lib/prayer-words"
import { findPrayer, fingerprint, forgetOld, forLeaders, lastDayFrom, loadPrayers, logProblem, notSaved, readWords, type PrayerRecord } from "@/lib/prayers"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/**
 * Prayers, for core leaders and admins. Reading them asks for a recent PIN: some
 * were written for the leaders only, and nobody else should open them on a phone
 * that was left on a table.
 */

const wrong = () => NextResponse.json({ error: "That didn't work. Please open the page again." }, { status: 400 })
const gone = () =>
  NextResponse.json({ error: "That one is gone. Another leader deleted it, or whoever wrote it took it down.", code: "GONE" }, { status: 404 })

/** The first names of the leaders who read these. */
async function readers(supabase: SupabaseClient, prayers: PrayerRecord[]): Promise<Map<string, string>> {
  const ids = new Set(prayers.flatMap((prayer) => [prayer, ...prayer.updates]).flatMap((one) => one.read_by ?? []))
  if (ids.size === 0) return new Map()
  const { data } = await supabase.from("members").select("id, first_name, nickname").in("id", [...ids])
  return new Map(data?.map((one) => [one.id, one.nickname || one.first_name]))
}

export async function GET() {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response
  try {
    const supabase = createRouteHandlerClient()
    const { enabled, today, prayers } = await loadPrayers(supabase)
    const names = await readers(supabase, prayers)
    return NextResponse.json({ enabled, today, prayers: prayers.map((one) => forLeaders(one, names)) } satisfies LeaderPrayersResponse)
  } catch (error) {
    logProblem("load them for leaders", error)
    return NextResponse.json({ error: "Couldn't load the prayers. Please try again." }, { status: 500 })
  }
}

/**
 * One from the leaders: { id, kind, words }, or an update to one of those:
 * { id, prayerId, words, answered }. It says that it's from the leaders, and it's
 * on the wall at once.
 */
export async function POST(request: Request) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response

  const { id, prayerId, kind, answered, ...body } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  if (!isUuid(id)) return wrong()
  const { words, problem } = readWords(body.words)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const today = manilaDay()
  // `read_by` stays empty. It's for whoever read one, and never for whoever wrote it.
  const seen = { words, place: "wall", written_on: today }
  const longer = { last_day: lastDayFrom(today) }
  if (prayerId !== undefined) {
    if (!isUuid(prayerId)) return wrong()
    const parent = await supabase.from("prayers").update(longer).eq("id", prayerId).eq("from_leaders", true).select("id").maybeSingle()
    if (parent.error) return notSaved("find what to add to", parent.error)
    if (!parent.data) return gone()
  }
  const { error } = prayerId
    ? await supabase.from("prayer_updates").insert({ ...seen, id, prayer_id: prayerId, answered: answered === true })
    : // Nobody has the key to it, so any leader may change it and no phone can.
      await supabase.from("prayers").insert({ ...seen, ...longer, id, kind: kind === "thanks" ? "thanks" : "ask", from_leaders: true, key_hash: fingerprint(newId()) })
  // 23505: the same one again, because the first answer got lost.
  if (error && error.code !== "23505") return notSaved("save one from the leaders", error)
  forgetOld(supabase)
  return NextResponse.json({ ok: true })
}

interface Part {
  /** The prayer itself, or one of its updates. */
  id: string
  /** Where this leader saw it. */
  was: Place
  place: Place
  /** Only when a name was taken out. */
  words?: string
}

const isPlace = (place: unknown): place is Place => place === "waiting" || place === "wall" || place === "leaders"
const asReason = (reason: unknown): Reason | null => (reason === "names" || reason === "help" ? reason : null)

function partsOf(parts: unknown): Part[] | null {
  if (!Array.isArray(parts) || parts.length === 0) return null
  const good = parts.flatMap((part: Record<string, unknown> | null) => {
    const { id, was, place, words } = part ?? {}
    return isUuid(id) && isPlace(was) && isPlace(place) ? [{ id, was, place, ...(typeof words === "string" && { words: tidy(words) }) }] : []
  })
  return good.length === parts.length ? good : null
}

/** What another leader did while this one was reading. */
function whatTheyDid({ place, reason, readBy }: { place: Place; reason: Reason | null; readBy: string | null }): string {
  const who = readBy ?? "Another leader"
  if (place === "wall") return `${who} has put this on the wall.`
  if (place === "waiting") return `${who} wants this to be read again.`
  return reason === "help" ? `${who} has marked this as serious.` : `${who} has kept this with the leaders.`
}

async function changed(supabase: SupabaseClient, id: string, part: string) {
  const prayer = await findPrayer(supabase, id)
  if (!prayer) return gone()
  const now = forLeaders(prayer, await readers(supabase, [prayer]))
  const { place, readBy } = now.updates.find((one) => one.id === part) ?? now
  return NextResponse.json({ error: whatTheyDid({ place, reason: now.reason, readBy }), code: "CHANGED", prayer: now }, { status: 409 })
}

/**
 * Where a leader puts what they've read: { id, saw, reason, parts }.
 *
 * `parts` is the prayer itself, some of its updates, or both. `reason` is what the
 * phone that wrote it is told, and `saw` is what it was when this leader read it.
 * If another leader has been quicker, nothing changes and the answer says what
 * they did. Undo is the same request the other way around.
 */
export async function PATCH(request: Request) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response

  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const parts = partsOf(body.parts)
  const [saw, reason] = [asReason(body.saw), asReason(body.reason)]
  if (!isUuid(body.id) || !parts) return wrong()
  for (const { words } of parts) {
    const problem = words === undefined ? null : problemWith(words)
    if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  try {
    const prayer = await findPrayer(supabase, body.id)
    if (!prayer) return gone()
    if (prayer.audience === "leaders" && parts.some((part) => part.place === "wall")) {
      return NextResponse.json({ error: "Whoever wrote this only wants the leaders to see it, so it can't go on the wall." }, { status: 400 })
    }

    const now = new Map([prayer, ...prayer.updates].map((one) => [one.id, one]))
    if (parts.some((part) => !now.has(part.id))) return gone()
    const isThere = ({ id, place, words }: Part) => now.get(id)!.place === place && (words === undefined || now.get(id)!.words === words)
    // The same tap again, or two leaders who agree.
    if (parts.every(isThere) && prayer.reason === reason) return NextResponse.json({ ok: true })
    const moved = parts.find((part) => now.get(part.id)!.place !== part.was)
    if (moved || prayer.reason !== saw) return changed(supabase, prayer.id, moved?.id ?? prayer.id)

    for (const { id, was, place, words } of parts) {
      const values = { place, read_by: place === "waiting" ? null : guard.session.memberId, ...(words !== undefined && { words }) }
      const { data, error } = await supabase
        .from(id === prayer.id ? "prayers" : "prayer_updates")
        .update(values)
        .eq("id", id)
        .eq("place", was)
        .select("id")
      if (error) return notSaved("put a prayer somewhere", error)
      if (data.length === 0) return changed(supabase, prayer.id, id)
    }
    if (prayer.reason !== reason) {
      const { error } = await supabase.from("prayers").update({ reason }).eq("id", prayer.id)
      if (error) return notSaved("say why", error)
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    return notSaved("put a prayer somewhere", error as { code?: string })
  }
}

/** As many ids as fit in one address. */
const AT_A_TIME = 100

/**
 * Delete some for good: { prayers: [ids], updates: [ids], was }. Only what's still
 * where this leader saw it. `left` says how many another leader had read by then.
 */
export async function DELETE(request: Request) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response

  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const idsIn = (list: unknown) => (Array.isArray(list) ? list.filter(isUuid) : [])
  const wanted = [["prayers", idsIn(body.prayers)], ["prayer_updates", idsIn(body.updates)]] as const
  if (!isPlace(body.was) || wanted.every(([, ids]) => ids.length === 0)) return wrong()

  const supabase = createRouteHandlerClient()
  let deleted = 0
  let left = 0
  for (const [table, ids] of wanted) {
    for (let from = 0; from < ids.length; from += AT_A_TIME) {
      const some = ids.slice(from, from + AT_A_TIME)
      const { data, error } = await supabase.from(table).delete().in("id", some).eq("place", body.was).select("id")
      if (error) return notSaved("delete prayers", error)
      deleted += data.length
      if (data.length === some.length) continue
      const { count } = await supabase.from(table).select("id", { count: "exact", head: true }).in("id", some)
      left += count ?? 0
    }
  }
  if (deleted > 0) await logAction(guard.session, deleted === 1 ? "delete_prayer" : "delete_prayers")
  return NextResponse.json({ ok: true, left })
}
