import { NextResponse } from "next/server"
import { requireFreshPin, requireRole } from "@/lib/admin-auth"
import { cleanEventInput, isLessonGone, LESSON_GONE, writeEvent } from "@/lib/event-input"
import { logAction } from "@/lib/leader-log"
import { addDays, manilaDay } from "@/lib/manila"
import { removePhotos } from "@/lib/photos"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

type Params = { params: Promise<{ id: string }> }

/**
 * Edit an event. Core leaders may fix an ordinary one, up to two weeks after it:
 * if it was saved with the wrong date, the door is shut until someone can
 * change it. Retreats and older events stay with admins.
 */
export async function PATCH(request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { values, problem } = await cleanEventInput(body, { creating: false })
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (Object.keys(values).length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const { data: event, error: readError } = await supabase
    .from("events")
    .select("id, event_date, registration_mode")
    .eq("id", id)
    .maybeSingle()
  if (readError) {
    console.error("event read error:", readError.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  if (!event) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })

  if (guard.session.role !== "admin") {
    const past = String(event.event_date).slice(0, 10) < addDays(manilaDay(), -14)
    const retreat = event.registration_mode === "retreat" || values.registration_mode === "retreat"
    if (past || retreat) {
      return NextResponse.json({ error: "Only an admin can change a retreat or an event from more than two weeks ago." }, { status: 403 })
    }
  }

  const { data, error } = await writeEvent(
    (fields) => supabase.from("events").update(fields).eq("id", id).select("id").maybeSingle(),
    values,
  )
  if (error?.code === "NOT_MIGRATED") {
    return NextResponse.json({ error: "That needs the database update first. Ask an admin." }, { status: 409 })
  }
  if (isLessonGone(error)) return NextResponse.json({ error: LESSON_GONE }, { status: 409 })
  if (error) {
    console.error("event update error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })
  return NextResponse.json({ ok: true })
}

/**
 * Delete an event and everyone's registration for it (the FK cascades). Admin,
 * with a recent PIN. Their baby photos go too, as the dialog promises: a file
 * that nothing points at would stay in storage for good.
 */
export async function DELETE(_request: Request, { params }: Params) {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })

  const supabase = createRouteHandlerClient()
  const { data: rows, error: photoError } = await supabase
    .from("attendance")
    .select("baby_photo_url")
    .eq("event_id", id)
    .not("baby_photo_url", "is", null)
  if (photoError) {
    console.error("event photos read error:", photoError.message)
    return NextResponse.json({ error: "Couldn't delete the event. Nothing was changed." }, { status: 500 })
  }

  const { data, error } = await supabase.from("events").delete().eq("id", id).select("id").maybeSingle()
  if (error) {
    console.error("event delete error:", error.message)
    return NextResponse.json({ error: "Couldn't delete the event. Nothing was changed." }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: "That event was already deleted." }, { status: 404 })

  await removePhotos(supabase, (rows ?? []).map((row) => row.baby_photo_url as string))
  await logAction(guard.session, "delete_event", { eventId: id })
  return NextResponse.json({ ok: true })
}
