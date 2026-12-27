import type { SheetCopy } from "@/lib/api-types"
import { isSheetsConfigured, removeAttendanceFromSheet, removeFromSheet, syncAttendanceToSheet, syncMembersToSheet, syncMemberToSheet } from "@/lib/google-sheets"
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

/** A brand-new member and their first check-in. */
export const pushRegistrationToSheets = (supabase: SupabaseClient, member: Member, eventId: string) =>
  bestEffort("registration", async () => {
    const name = await eventName(supabase, eventId)
    await syncMemberToSheet(member)
    await syncAttendanceToSheet(`${member.first_name} ${member.last_name}`, member.email, name, new Date().toISOString())
  })

/** Only the check-in, for someone whose own row is in the sheet already. */
export const pushAttendanceToSheets = (
  supabase: SupabaseClient,
  member: { first_name: string; last_name: string; email: string },
  eventId: string,
  at: string = new Date().toISOString(),
) =>
  bestEffort("check-in", async () => {
    const name = await eventName(supabase, eventId)
    await syncAttendanceToSheet(`${member.first_name} ${member.last_name}`, member.email, name, at)
  })

/** A check-in that was taken back: the wrong person was tapped, or they weren't there yet. */
export const takeBackInSheets = (supabase: SupabaseClient, memberId: string, eventId: string) =>
  bestEffort("check-in taken back", async () => {
    const [name, { data: member }] = await Promise.all([
      eventName(supabase, eventId),
      supabase.from("members").select("email").eq("id", memberId).maybeSingle(),
    ])
    if (member) await removeAttendanceFromSheet(member.email, name)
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
