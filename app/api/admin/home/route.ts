import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import type { BirthdayItem, ConsoleEvent, HomeResponse } from "@/lib/api-types"
import { byStart, consoleEvents, couldBeOnNow, todaysEvent, whenIsIt } from "@/lib/console-events"
import { loadDiscipling } from "@/lib/discipling"
import { leads, meetsOn } from "@/lib/discipling-rules"
import { isWaiting } from "@/lib/follow-ups"
import { isBubbleFile, isImported, isUntouched } from "@/lib/imported"
import { treatAsMinor, upcomingBirthdays } from "@/lib/insights"
import { laceOf, longestWaitFirst } from "@/lib/keeping-up"
import { addDays, manilaDay } from "@/lib/manila"
import { DISCIPLESHIP_VERSION, isMissing } from "@/lib/migrated"
import { birthdayWindow, briefs, careList, loadFollowUps } from "@/lib/people"
import { UNSET_PIN } from "@/lib/pin"
import { countWaiting, loadPrayers } from "@/lib/prayers"
import { loadRoster } from "@/lib/roster"
import { loadLibrary, toBrief } from "@/lib/studies/library"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { lastTimesOf, loadTalks } from "@/lib/talks"

const STEPS = "The steps are in docs/update-december-2026.md, with the app's code."

/** '1 birthday is ...' or '7 birthdays are ...' */
const oneOrMany = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`)

/** What an admin should put right, the most serious first. */
async function toTidyUp(
  supabase: SupabaseClient,
  { events, today, remembers, connects }: { events: ConsoleEvent[]; today: string; remembers: boolean; connects: boolean },
): Promise<HomeResponse["checks"]> {
  const [security, { data: version, error: noVersion }, { count: unset }, { data: withBirthday }, { data: photos }] = await Promise.all([
    // Clears a counter nobody has. All that matters is whether the function is there.
    supabase.rpc("throttle_clear", { p_key: "nobody" }),
    supabase.rpc("discipleship_version"),
    supabase.from("members").select("id", { count: "exact", head: true }).eq("pin", UNSET_PIN).eq("is_guest", false),
    supabase
      .from("members")
      .select("created_at, updated_at, privacy_consent_at")
      .not("birthdate", "is", null)
      .limit(1000)
      .returns<{ created_at: string; updated_at: string; privacy_consent_at: string | null }[]>(),
    supabase.from("members").select("photo_url").like("photo_url", "http%").limit(1000).returns<{ photo_url: string }[]>(),
  ])

  const checks: HomeResponse["checks"] = []
  if (isMissing(security.error)) {
    checks.push({
      id: "security",
      text: `The security update hasn't run yet. PINs can be read, and strangers can add people. ${STEPS}`,
    })
  }
  if (!remembers) {
    checks.push({
      id: "migration",
      text: `The follow-ups update hasn't run yet. Follow-ups, headcounts and event times switch on once it does. ${STEPS}`,
    })
  }
  if (!connects) {
    checks.push({
      id: "discipleship",
      text: `The discipleship and Bible study update hasn't run yet. Disciples, Lifelines, lessons and the Pray page switch on once it does. ${STEPS}`,
    })
  } else if (isMissing(noVersion) || (typeof version === "number" && version < DISCIPLESHIP_VERSION)) {
    checks.push({
      id: "discipleship",
      text: `The discipleship and Bible study update has changed since you ran it. Please run the new one too. Nothing gets lost, and until then some things can't be saved. ${STEPS}`,
    })
  }
  // Asked for a month. If they didn't come there is nothing to mark, and later nobody remembers.
  const unmarked = events
    .filter((event) => event.mode === "retreat" && event.phase === "past" && event.registered > 0 && event.day >= addDays(today, -30))
    .at(-1)
  if (unmarked) {
    checks.push({
      id: "unmarked",
      text: `${oneOrMany(
        unmarked.registered,
        `person signed up for ${unmarked.name} and was never marked.`,
        `people signed up for ${unmarked.name} and were never marked.`,
      )} Did they come?`,
      href: `/admin/checkin?event=${unmarked.id}`,
    })
  }
  if (unset) {
    checks.push({
      id: "pins",
      text: oneOrMany(
        unset,
        "member hasn't chosen a PIN yet. Their page stays locked until they do.",
        "members haven't chosen a PIN yet. Their pages stay locked until they do.",
      ),
      href: "/admin/members?show=no-pin",
    })
  }
  const doubtful = (withBirthday ?? []).filter((member) => isImported(member) && isUntouched(member)).length
  if (doubtful) {
    checks.push({
      id: "birthdays",
      text: oneOrMany(
        doubtful,
        "birthday from the old app may be a day early. Check it before greeting them.",
        "birthdays from the old app may be a day early. Check a few before greeting anyone.",
      ),
      href: "/admin/tools",
    })
  }
  const oldPhotos = (photos ?? []).filter((member) => isBubbleFile(member.photo_url)).length
  if (oldPhotos) {
    checks.push({
      id: "photos",
      text: oneOrMany(
        oldPhotos,
        "profile photo is still on the old app, and will be lost when it closes.",
        "profile photos are still on the old app, and will be lost when it closes.",
      ),
      href: "/admin/tools",
    })
  }
  return checks
}

/** The first screen a leader sees: what's on, how the last one went, who to greet. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [roster, followUps, discipling, library, { prayers }, talks] = await Promise.all([
      loadRoster(supabase),
      loadFollowUps(supabase),
      loadDiscipling(supabase),
      loadLibrary(supabase),
      loadPrayers(supabase),
      loadTalks(supabase, manilaDay()),
    ])
    const { lifelines, met } = discipling
    const { today, timeline } = roster
    const events = consoleEvents(roster)
    const byDay = [...events.values()].sort(byStart)

    const todayEvent = todaysEvent(byDay)
    const next = byDay.find((event) => event.phase === "upcoming" && event.visible) ?? null
    // Only once a headcount can be saved. Before that it could never be closed.
    const unclosed = followUps.enabled
      ? (byDay
          .filter((event) => event.phase === "past" && event.attended > 0 && event.day >= addDays(today, -14) && !event.doorClosedAt)
          .at(-1) ?? null)
      : null

    const lastHeld = timeline.held.filter((event) => event.event_date < today).at(-1)
    const lastNew = lastHeld ? timeline.firstTimers(lastHeld.id).length : 0

    // Without the taps under Follow-ups: those the list has by itself.
    const noted = lastTimesOf(roster, discipling, talks, [])
    const care = await careList(supabase, roster, followUps.rows, (id) => noted(id).talked, guard.session.memberId)
    const waiting = [...care.firstTimers, ...care.missing].filter(isWaiting)

    const window = birthdayWindow(roster)
    const upcoming = upcomingBirthdays(roster.people, window.until, today)
    const brief = await briefs(supabase, upcoming.map(({ person }) => person), today)
    const birthdays: BirthdayItem[] = upcoming.map(({ person, day, inDays, turning }) => ({
      ...brief.get(person.id)!,
      minor: treatAsMinor(person.birthdate, today),
      day,
      inDays,
      turning: turning === 18 || turning === 23 ? turning : null,
    }))

    const lesson = (id: string | null) => library.studies.find((study) => study.id === (id ?? library.thisWeekId) && study.published)
    const lifelinesToday = lifelines
      .filter(
        (one) => one.active && meetsOn(one, today) && one.people.some(({ memberId, role }) => memberId === guard.session.memberId && leads(role)),
      )
      .map(({ id, name, startTime, place, studyId }) => {
        const study = lesson(studyId)
        const tonight = met.find((one) => one.lifelineId === id && one.day === today) ?? null
        return { id, name, startTime, place, study: study ? toBrief(study) : null, ownStudy: study !== undefined && study.id === studyId, met: tonight }
      })

    const { memberId: me } = guard.session
    const lately = lastTimesOf(roster, discipling, talks, followUps.rows)
    const longWait = discipling.links
      .filter((link) => link.kind === "disciple" && link.disciplerId === me)
      .flatMap((link) => roster.personById.get(link.discipleId) ?? [])
      .map((person) => ({ person, talked: lately(person.id).talked }))
      .filter(({ talked }) => laceOf(talked, today) !== "tight")
      .sort(longestWaitFirst)
    const first = longWait.slice(0, 3)
    const disciple = await briefs(supabase, first.map(({ person }) => person), today)

    const calledBy = (id: string | null) => {
      const leader = roster.personById.get(id ?? "")
      return leader ? leader.nickname || leader.first_name : null
    }

    const yearStart = addDays(today, -365)
    const checks =
      guard.session.role === "admin"
        ? await toTidyUp(supabase, { events: byDay, today, remembers: followUps.enabled, connects: library.enabled })
        : []

    // The time is what tells the app from when on to check people in. It has a place for one since the update that brought the follow-ups.
    const noTime = (event: ConsoleEvent) => (followUps.enabled && event.mode === "checkin" && !event.startTime && !event.doorClosedAt ? { noTime: true } : {})
    const about = (event: ConsoleEvent, why: "today" | "next") => ({ event, why, ...noTime(event) })
    const response: HomeResponse = {
      today,
      focus: todayEvent ? about(todayEvent, "today") : unclosed ? { event: unclosed, why: "unclosed" } : next ? about(next, "next") : null,
      next: next && { ...next, ...noTime(next) },
      alsoOn: byDay.filter((event) => event.visible && event.id !== todayEvent?.id && !event.doorClosedAt && couldBeOnNow(event)).map((event) => ({ id: event.id, name: event.name, when: whenIsIt(event) })),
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
      disciples: {
        waiting: longWait.length,
        people: first.map(({ person, talked }) => ({
          ...disciple.get(person.id)!,
          minor: treatAsMinor(person.birthdate, today),
          talked: talked && { ...talked, by: talked.by === me ? "You" : calledBy(talked.by) },
        })),
      },
      lifelinesToday,
      prayers: countWaiting(prayers),
      checks,
    }
    return NextResponse.json(response)
  } catch (error) {
    console.error("home error:", error)
    return NextResponse.json({ error: "Couldn't load this page. Please try again." }, { status: 500 })
  }
}
