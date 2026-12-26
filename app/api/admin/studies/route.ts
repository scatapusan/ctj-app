import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import type { StudiesResponse } from "@/lib/api-types"
import { NEEDS_UPDATE } from "@/lib/discipling"
import { isMissing } from "@/lib/migrated"
import { freeSlug, loadLibrary, slugFor, toColumns, toRow } from "@/lib/studies/library"
import { starterBySlug } from "@/lib/studies/starters"
import { cleanStudyInput } from "@/lib/studies/study-input"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/** Our library, drafts too. Admin or core. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  try {
    const { enabled, studies, thisWeekId } = await loadLibrary(createRouteHandlerClient())
    const response: StudiesResponse = { enabled, studies: studies.map(toRow), thisWeekId }
    return NextResponse.json(response)
  } catch (error) {
    console.error("lessons list error:", error)
    return NextResponse.json({ error: "Couldn't load the lessons. Please try again." }, { status: 500 })
  }
}

type Row = Record<string, unknown>
type Saved = { id: string; slug: string }

/** Two leaders can want the same address in the same moment. */
const TRIES = 3

async function insert(supabase: SupabaseClient, row: Row, wanted: string) {
  for (let tries = 1; ; tries++) {
    const taken = await supabase.from("studies").select("slug").returns<{ slug: string }[]>()
    if (taken.error) return { data: null, error: taken.error }
    const slug = freeSlug(wanted, taken.data.map((one) => one.slug))
    const { data, error } = await supabase.from("studies").insert({ ...row, slug }).select("id, slug").single<Saved>()
    if (!error || tries === TRIES || !error.message.includes("studies_slug_key")) return { data, error }
  }
}

/** The one that's there, when this ready-made lesson has been added before. */
async function alreadyAdded(supabase: SupabaseClient, starter: string) {
  const { data } = await supabase.from("studies").select("id, slug").eq("starter", starter).maybeSingle<Saved>()
  return data
}

/**
 * The same form again: its first try was saved, and the reply got lost. The
 * lesson takes what the form says now, unless it has been changed on its own page
 * since. An old form mustn't undo that.
 */
async function saveAgain(supabase: SupabaseClient, id: unknown, row: Row) {
  const { data: before } = await supabase.from("studies").select("created_at, updated_at").eq("id", id).maybeSingle()
  if (!before || before.updated_at !== before.created_at) return null
  const { data } = await supabase.from("studies").update(row).eq("id", id).eq("updated_at", before.updated_at).select("id, slug").maybeSingle<Saved>()
  return data
}

/**
 * Add a lesson. { starter, published } copies a ready-made one, once: a second
 * try gives back the one that's there. { id, published, ...words } is one they
 * wrote, with the id its form made when it opened.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const starter = typeof body.starter === "string" ? starterBySlug(body.starter) : null
  if (body.starter !== undefined && !starter) return NextResponse.json({ error: "That ready-made lesson isn't in the app anymore." }, { status: 404 })
  if (!starter && !isUuid(body.id)) return NextResponse.json({ error: "Couldn't save the lesson. Please try again." }, { status: 400 })

  const { values, problem } = await cleanStudyInput(starter ? { ...starter } : body, { creating: true })
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const row: Row = { ...toColumns(values), is_published: body.published === true }
  const { data, error } = await insert(
    supabase,
    { ...row, ...(starter ? { starter: starter.slug } : { id: body.id }), created_by: guard.session.memberId },
    starter?.slug ?? slugFor(values.title!),
  )
  if (data) return NextResponse.json({ ok: true, ...data })
  if (isMissing(error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (error?.code === "23505") {
    const saved = starter ? await alreadyAdded(supabase, starter.slug) : await saveAgain(supabase, body.id, row)
    if (saved) return NextResponse.json({ ok: true, ...saved })
    return NextResponse.json({ error: "That lesson is saved already. Close this, then open it from Lessons to change it." }, { status: 409 })
  }
  console.error("lesson create error:", error?.message)
  return NextResponse.json({ error: "Couldn't save the lesson. Please try again." }, { status: 500 })
}
