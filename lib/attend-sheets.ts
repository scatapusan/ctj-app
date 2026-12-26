import type { SheetCopy } from "@/lib/api-types"
import { isSheetsConfigured, removeFromSheet, syncMemberToSheet, syncAttendanceToSheet } from "@/lib/google-sheets"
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

/**
 * Best-effort, server-side Sheets sync for a brand-new member + their first
 * check-in. Never throws — a Sheets outage must not fail registration.
 */
export async function pushRegistrationToSheets(supabase: SupabaseClient, member: Member, eventId: string): Promise<void> {
  if (!isSheetsConfigured()) return
  try {
    const name = await eventName(supabase, eventId)
    await syncMemberToSheet(member)
    await syncAttendanceToSheet(`${member.first_name} ${member.last_name}`, member.email, name, new Date().toISOString())
  } catch (err) {
    console.error("Sheets sync (registration) failed:", err)
  }
}

/**
 * Best-effort, server-side attendance-only sync for an existing member's
 * check-in (their member row already exists in the sheet). Never throws.
 */
export async function pushAttendanceToSheets(
  supabase: SupabaseClient,
  member: { first_name: string; last_name: string; email: string },
  eventId: string,
  at: string = new Date().toISOString(),
): Promise<void> {
  if (!isSheetsConfigured()) return
  try {
    const name = await eventName(supabase, eventId)
    await syncAttendanceToSheet(`${member.first_name} ${member.last_name}`, member.email, name, at)
  } catch (err) {
    console.error("Sheets sync (check-in) failed:", err)
  }
}

/** Best-effort copy of one member's details, and of a corrected email. Never throws. */
export async function pushMemberToSheets(member: Member, emailBefore?: string): Promise<void> {
  if (!isSheetsConfigured()) return
  try {
    await syncMemberToSheet(member, emailBefore)
  } catch (err) {
    console.error("Sheets sync (member) failed:", err)
  }
}

/** How long an admin waits for Google before being told that it didn't answer. */
const SHEET_PATIENCE_MS = 8_000

/**
 * Take someone who was just deleted out of the sheet too. Unlike the rest of
 * this file it says how that went: whoever deleted them may be about to tell a
 * parent that everything is gone.
 */
export async function removeFromSheets(email: string): Promise<SheetCopy> {
  if (!isSheetsConfigured()) return "none"
  const tooLong = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("no answer from Google")), SHEET_PATIENCE_MS),
  )
  try {
    await Promise.race([removeFromSheet(email), tooLong])
    return "removed"
  } catch (err) {
    console.error("Sheets removal failed:", err)
    return "left"
  }
}
