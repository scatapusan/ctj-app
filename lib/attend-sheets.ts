import type { SheetCopy } from "@/lib/api-types"
import { isSheetsConfigured, removeAttendanceFromSheet, removeFromSheet, sameLine, syncAttendanceToSheet, syncMembersToSheet, syncMemberToSheet } from "@/lib/google-sheets"
import { came } from "@/lib/insights"
import { loadWalks } from "@/lib/sheet-walks"
import { MEMBER_COLUMNS } from "@/lib/supabase"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import type { Member } from "@/lib/types"
import type { SupabaseClient } from "@supabase/supabase-js"

async function eventName(supabase: SupabaseClient, eventId: string): Promise<string> {
  try {
    const { data } = await supabase.from("events").select("name").eq("id", eventId).maybeSingle()
    return data?.name ?? "Unknown Event"
  } catch {
    return "Unknown Event"
  }
}

/** Nothing here ever throws: Google being down must not fail what somebody has just saved. */
async function bestEffort(what: string, copy: () => Promise<unknown>): Promise<void> {
  if (!isSheetsConfigured()) return
  try {
    await copy()
  } catch (err) {
    console.error(`Sheets sync (${what}) failed:`, err)
  }
}

type Someone = Pick<Member, "id" | "first_name" | "last_name" | "email">

/** A brand-new member and their first check-in. */
export const pushRegistrationToSheets = (supabase: SupabaseClient, member: Member, eventId: string) =>
  bestEffort("registration", async () => {
    await syncMemberToSheet(member)
    await addLine(supabase, member, eventId)
  })

/** Only the check-in, for someone whose own row is in the sheet already. */
export const pushAttendanceToSheets = (supabase: SupabaseClient, member: Someone, eventId: string) =>
  bestEffort("check-in", () => addLine(supabase, member, eventId))

/** When they came, as it's on file. Null when they aren't on the list, or not anymore. */
async function cameAt(supabase: SupabaseClient, memberId: string, eventId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("attendance")
    .select("status, checked_in_at, attended_at")
    .eq("event_id", eventId)
    .eq("member_id", memberId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data && came(data) ? ((data.attended_at ?? data.checked_in_at) as string) : null
}

async function addLine(supabase: SupabaseClient, member: Someone, eventId: string): Promise<void> {
  const [name, at] = await Promise.all([eventName(supabase, eventId), cameAt(supabase, member.id, eventId)])
  if (!at) return
  await syncAttendanceToSheet(`${member.first_name} ${member.last_name}`, member.email, name, at)
  // Google can take seconds. Whoever took it back in the meantime looked for this line before it was there. And whoever was
  // tapped in again a moment after an Undo may have two of them now: the first one stayed, because they were back already.
  const wasTakenOut = Date.now() - (takenOut.get(`${member.id} ${eventId}`) ?? 0) < A_MOMENT_MS
  if (wasTakenOut || (await cameAt(supabase, member.id, eventId)) !== at) await takeLineOut(supabase, member.id, eventId, { email: member.email, name, at })
}

/** When a line of theirs was last taken out here. Only for a moment: it's about somebody who's tapped in, out and in again. */
const takenOut = new Map<string, number>()
const A_MOMENT_MS = 2 * 60_000

function takeLineOut(supabase: SupabaseClient, memberId: string, eventId: string, { email, name, at }: { email: string; name: string; at: string }) {
  for (const [who, when] of takenOut) if (Date.now() - when > A_MOMENT_MS) takenOut.delete(who)
  takenOut.set(`${memberId} ${eventId}`, Date.now())
  return removeAttendanceFromSheet(email, name, at, async () => {
    const now = await cameAt(supabase, memberId, eventId)
    return now !== null && sameLine(now, at)
  })
}

/** A check-in that was taken back: the wrong person was tapped, or they weren't there yet. `at` is when it was made. */
export const takeBackInSheets = (supabase: SupabaseClient, memberId: string, eventId: string, at: string) =>
  bestEffort("check-in taken back", async () => {
    const [name, { data: member }] = await Promise.all([
      eventName(supabase, eventId),
      supabase.from("members").select("email").eq("id", memberId).maybeSingle(),
    ])
    if (member) await takeLineOut(supabase, memberId, eventId, { email: member.email, name, at })
  })

/** Someone put on file a moment ago. Nobody can have connected them to anyone yet, so there's nothing to look up. */
export const pushNewcomerToSheets = (member: Member) => bestEffort("new member", () => syncMemberToSheet(member))

/** One member's details, and a corrected email. Their name is in the rows of the people they walk with too, so those go along. */
export const pushMemberToSheets = (member: Member, emailBefore?: string) =>
  bestEffort("member", async () => {
    const supabase = createRouteHandlerClient()
    const walks = await loadWalks(supabase)
    await syncMemberToSheet(member, emailBefore, await loadMembers(supabase, walks.around(member.id)), walks.of)
  })

/** These people walk with somebody else now, or with nobody. Or what they typed about it has changed. */
export const pushWalksToSheets = (memberIds: string[]) => bestEffort("who walks with whom", () => copyWalks(memberIds))

/** The same for everyone in a Lifeline, and for whoever has just left it. */
export const pushLifelineToSheets = (lifelineId: string, left: string[] = []) =>
  bestEffort("Lifeline", async () => {
    const { data, error } = await createRouteHandlerClient().from("lifeline_people").select("member_id").eq("lifeline_id", lifelineId)
    if (error) throw new Error(error.message)
    await copyWalks([...data.map((one) => one.member_id as string), ...left])
  })

async function copyWalks(memberIds: string[]): Promise<void> {
  if (memberIds.length === 0) return
  const supabase = createRouteHandlerClient()
  const [members, walks] = await Promise.all([loadMembers(supabase, memberIds), loadWalks(supabase)])
  await syncMembersToSheet(members, walks.of)
}

async function loadMembers(supabase: SupabaseClient, ids: string[]): Promise<Member[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase.from("members").select(MEMBER_COLUMNS).in("id", ids).returns<Member[]>()
  if (error) throw new Error(error.message)
  return data
}

/** How long an admin waits for Google before being told that it didn't answer. */
const SHEET_PATIENCE_MS = 8_000

/**
 * Take someone who was just deleted out of the sheet too, also out of the rows of
 * `others` they walked with. Unlike the rest of this file it says how that went:
 * whoever deleted them may be about to tell a parent that everything is gone.
 */
export async function removeFromSheets(email: string, others: string[] = []): Promise<SheetCopy> {
  if (!isSheetsConfigured()) return "none"
  const tooLong = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("no answer from Google")), SHEET_PATIENCE_MS),
  )
  try {
    await Promise.race([removeFromSheet(email).then(() => copyWalks(others)), tooLong])
    return "removed"
  } catch (err) {
    console.error("Sheets removal failed:", err)
    return "left"
  }
}
