import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import type { BirthdayItem, HomeResponse } from "@/lib/api-types"
import { consoleEvents } from "@/lib/console-events"
import { isImported, isUntouched } from "@/lib/imported"
import { upcomingBirthdays } from "@/lib/insights"
import { addDays } from "@/lib/manila"
import { birthdayWindow, briefs, careList, isWaiting, loadFollowUps } from "@/lib/people"
import { UNSET_PIN } from "@/lib/pin"
import { loadRoster } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"

/** The first screen a leader sees: what's on, how the last one went, who to greet. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [roster, followUps] = await Promise.all([loadRoster(supabase), loadFollowUps(supabase)])
    const { today, timeline } = roster
    const events = consoleEvents(roster)
    const byDay = [...events.values()].sort((a, b) => a.day.localeCompare(b.day))

    const todayEvent = byDay.find((event) => event.phase === "today" && event.visible) ?? null
    const next = byDay.find((event) => event.phase === "upcoming" && event.visible) ?? null
    // Only once a headcount can be saved. Before that it could never be closed.
    const unclosed = followUps.enabled
      ? (byDay
          .filter((event) => event.phase === "past" && event.attended > 0 && event.day >= addDays(today, -14) && !event.doorClosedAt)
          .at(-1) ?? null)
      : null

    const lastHeld = timeline.held.filter((event) => event.event_date < today).at(-1)
    const lastNew = lastHeld ? timeline.firstTimers(lastHeld.id).length : 0

    const care = await careList(supabase, roster, followUps.rows)
    const waiting = [...care.firstTimers, ...care.missing].filter(isWaiting)

    const window = birthdayWindow(roster)
    const upcoming = upcomingBirthdays(roster.people, window.until, today)
    const brief = await briefs(supabase, upcoming.map(({ person }) => person), today)
    const birthdays: BirthdayItem[] = upcoming.map(({ person, day, inDays, turning }) => ({
      ...brief.get(person.id)!,
      day,
      inDays,
      turning: turning === 18 || turning === 23 ? turning : null,
    }))

    const yearStart = addDays(today, -365)
    const checks: HomeResponse["checks"] = []
    if (guard.session.role === "admin") {
      const { count: unset } = await supabase
        .from("members")
        .select("id", { count: "exact", head: true })
        .eq("pin", UNSET_PIN)
        .eq("is_guest", false)
      const unmarked = byDay.filter((event) => event.mode === "retreat" && event.phase === "past" && event.registered > 0).at(-1)
      if (unmarked) {
        checks.push({
          id: "unmarked",
          text: `${unmarked.registered} signed up for ${unmarked.name} and were never marked. Did they come?`,
          href: `/admin/checkin?event=${unmarked.id}`,
        })
      }
      if (unset) {
        checks.push({
          id: "pins",
          text: `${unset} members haven't chosen a PIN yet. Their profiles stay shut until they do.`,
          href: "/admin/members?show=no-pin",
        })
      }
      const [{ data: withBirthday }, { count: oldPhotos }] = await Promise.all([
        supabase
          .from("members")
          .select("created_at, updated_at, privacy_consent_at")
          .not("birthdate", "is", null)
          .limit(1000)
          .returns<{ created_at: string; updated_at: string; privacy_consent_at: string | null }[]>(),
        supabase.from("members").select("id", { count: "exact", head: true }).like("photo_url", "http%"),
      ])
      const doubtful = (withBirthday ?? []).filter((member) => isImported(member) && isUntouched(member)).length
      if (doubtful > 0) {
        checks.push({
          id: "birthdays",
          text: `${doubtful} birthdays from the old app may be a day early. Check a few before greeting anyone.`,
          href: "/admin/tools",
        })
      }
      if (oldPhotos) {
        checks.push({
          id: "photos",
          text: `${oldPhotos} profile photos still live on the old app, and go when it does.`,
          href: "/admin/tools",
        })
      }
      if (!followUps.enabled) {
        checks.push({
          id: "migration",
          text: "Two database updates are waiting. Follow-ups, headcounts and event times switch on once they run.",
        })
      }
    }

    const response: HomeResponse = {
      today,
      focus: todayEvent
        ? { event: todayEvent, why: "today" }
        : unclosed
          ? { event: unclosed, why: "unclosed" }
          : next
            ? { event: next, why: "next" }
            : null,
      next,
      last: lastHeld
        ? {
            event: events.get(lastHeld.id)!,
            firstTimers: lastNew,
            returning: timeline.attendedCount(lastHeld.id) - lastNew,
          }
        : null,
      year: timeline.held
        .filter((event) => event.event_date > yearStart)
        .map((event) => ({
          eventId: event.id,
          name: event.name,
          day: event.event_date,
          attended: timeline.attendedCount(event.id),
          firstTimers: timeline.firstTimers(event.id).length,
          headcount: event.headcount ?? null,
        })),
      followUps: { waiting: waiting.length, people: waiting.slice(0, 3) },
      birthdays: { ...window, people: birthdays },
      checks,
    }
    return NextResponse.json(response)
  } catch (error) {
    console.error("home error:", error)
    return NextResponse.json({ error: "Couldn't load this page. Please try again." }, { status: 500 })
  }
}
