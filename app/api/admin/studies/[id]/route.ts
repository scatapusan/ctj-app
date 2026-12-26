import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import { NEEDS_UPDATE } from "@/lib/discipling"
import { logAction } from "@/lib/leader-log"
import { isMissing } from "@/lib/migrated"
import { loadLibrary, toColumns, toStudy, whoUses, type StudyRecord } from "@/lib/studies/library"
import { readLesson } from "@/lib/studies/reading"
import { cleanStudyInput } from "@/lib/studies/study-input"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

type Params = { params: Promise<{ id: string }> }

const gone = () => NextResponse.json({ error: "That lesson was deleted." }, { status: 404 })
const refuse = (error: string, more = {}) => NextResponse.json({ error, ...more }, { status: 409 })
const failed = (what: string, error: unknown) => {
  console.error(`lesson ${what} error:`, error)
  return NextResponse.json({ error: `Couldn't ${what} the lesson. Please try again.` }, { status: 500 })
}

/** One lesson with the words of its passage, a draft or not, and who uses it. */
export async function GET(_request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params

  try {
    const supabase = createRouteHandlerClient()
    const { studies, thisWeekId } = await loadLibrary(supabase)
    const study = studies.find((one) => one.id === id)
    if (!study) return gone()
    const [reading, usedBy] = await Promise.all([readLesson(study), whoUses(supabase, id)])
    return NextResponse.json({ study, thisWeek: study.id === thisWeekId, reading, usedBy })
  } catch (error) {
    return failed("load", error)
  }
}

/** This week's lesson is the last one chosen. With the others cleared, taking it down never brings back an old one. */
const onlyThisWeek = (supabase: SupabaseClient, id: string) =>
  supabase.from("studies").update({ featured_at: null }).neq("id", id).not("featured_at", "is", null)

/**
 * { ...words, updatedAt, published, thisWeek }, any of them. `updatedAt` is the
 * version the words were changed from: if another leader has saved theirs since,
 * nothing is saved and `study` in the answer is what's there now.
 *
 * This week's lesson can't be a draft, so hiding it also ends its week.
 */
export async function PATCH(request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return gone()

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { values, problem } = await cleanStudyInput(body, { creating: false })
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const now = new Date().toISOString()
  const words = toColumns(values)
  const rewritten = Object.keys(words).length > 0
  const changes: Record<string, unknown> = { ...words, ...(rewritten && { updated_at: now }) }
  if (typeof body.published === "boolean") changes.is_published = body.published
  if (typeof body.thisWeek === "boolean") changes.featured_at = body.thisWeek ? now : null
  if (body.published === false) changes.featured_at = null
  if (Object.keys(changes).length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  let write = supabase.from("studies").update(changes).eq("id", id)
  if (rewritten && typeof body.updatedAt === "string") write = write.eq("updated_at", body.updatedAt)
  if (changes.featured_at && body.published !== true) write = write.eq("is_published", true)
  const { data, error } = await write.select("*").maybeSingle<StudyRecord>()
  if (isMissing(error)) return refuse(NEEDS_UPDATE)
  if (error) return failed("save", error.message)

  if (!data) {
    const current = await supabase.from("studies").select("*").eq("id", id).maybeSingle<StudyRecord>()
    if (current.error) return failed("save", current.error.message)
    if (!current.data) return gone()
    if (changes.featured_at && !current.data.is_published) return refuse("That one is still a draft. Show it on the Study page first.")
    return refuse("Another leader changed this lesson while you were writing.", { code: "CHANGED", study: toStudy(current.data) })
  }
  if (changes.featured_at) {
    const others = await onlyThisWeek(supabase, id)
    // The newest wins anyway.
    if (others.error) console.error("last week's lesson error:", others.error.message)
  }
  return NextResponse.json({ ok: true, study: toStudy(data) })
}

/**
 * Delete a lesson. Meetings and events that used it stay, and they keep what was
 * read: the passage is written on any that only pointed at the lesson.
 */
export async function DELETE(_request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return gone()

  const supabase = createRouteHandlerClient()
  const { data: lesson, error } = await supabase.from("studies").select("passage").eq("id", id).maybeSingle()
  if (isMissing(error)) return refuse(NEEDS_UPDATE)
  if (error) return failed("delete", error.message)
  if (!lesson) return gone()

  for (const table of ["meetups", "events"]) {
    const kept = await supabase.from(table).update({ passage: lesson.passage }).eq("study_id", id).is("passage", null)
    if (kept.error) return failed("delete", kept.error.message)
  }
  const deleted = await supabase.from("studies").delete().eq("id", id)
  if (deleted.error) return failed("delete", deleted.error.message)
  await logAction(guard.session, "delete_lesson")
  return NextResponse.json({ ok: true })
}
