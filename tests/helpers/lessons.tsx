import { vi } from "vitest"
import { render } from "@testing-library/react"
import { ConsoleProvider } from "@/components/admin/console"
import { Toaster } from "@/components/ui/toaster"
import type { StudiesResponse, Study } from "@/lib/api-types"
import { toRow, type LessonUse } from "@/lib/studies/library"
import { readLesson } from "@/lib/studies/reading"
import { readTyped } from "@/lib/studies/study-input"

/** The leaders' library with a small server behind it. The test file mocks next/navigation. */

export const lesson = (more: Partial<Study> = {}): Study => ({
  id: "11111111-1111-4111-8111-111111111111",
  slug: "the-vine",
  title: "The vine",
  passage: "John 15:1-11",
  series: "I am",
  position: 6,
  bigIdea: "Stay close to Jesus, and good things will grow.",
  opener: "Have you ever tried to grow a plant?",
  questions: ["Who is the vine?", "What kind of fruit does Jesus mean?"],
  liveIt: "Pick one small way to stay close to Jesus.",
  prayer: "Jesus, you are the vine. Amen.",
  memoryVerse: "John 15:5",
  leaderNotes: "It's the opposite of trying harder.\n\nVerse 6 worries some people.",
  starter: "the-vine",
  published: true,
  updatedAt: "2026-12-26T08:00:00.000Z",
  ...more,
})

export interface Sent {
  method: string
  url: string
  body: Record<string, unknown>
}
type Answer = { status?: number; json: unknown }

export const server = {
  studies: [] as Study[],
  thisWeekId: null as string | null,
  usedBy: { lifelines: [], events: [] } as LessonUse,
  enabled: true,
  /** Changes that were sent, in order. */
  sent: [] as Sent[],
  /** Answer one request differently. "no signal" for none at all, "lost" when it's saved and only the reply goes missing. */
  instead: (() => null) as (request: Sent) => Answer | "no signal" | "lost" | null,
}

export function aLibrary(...studies: Study[]) {
  Object.assign(server, { studies, thisWeekId: null, usedBy: { lifelines: [], events: [] }, enabled: true, sent: [], instead: () => null })
  // jsdom has none of these. The switches, the forms and the messages use them.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Object.assign(window.HTMLElement.prototype, { scrollIntoView: vi.fn(), setPointerCapture: vi.fn() })
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const request: Sent = { method: init.method ?? "GET", url, body: init.body ? JSON.parse(String(init.body)) : {} }
    if (request.method !== "GET") server.sent.push(request)
    const special = server.instead(request)
    if (special === "no signal") throw new TypeError("Failed to fetch")
    const { status = 200, json } = special && special !== "lost" ? special : await usual(request)
    if (special === "lost") throw new TypeError("Failed to fetch")
    return new Response(JSON.stringify(json), { status })
  })
}

async function usual({ method, url, body }: Sent): Promise<Answer> {
  if (url === "/api/admin/me") return { json: { authenticated: true } }
  const [path, query] = url.split("?")
  if (path === "/api/admin/studies/passage") {
    const { read, passage, problem } = await readTyped(new URLSearchParams(query).get("ref") ?? "")
    return problem === null ? { json: { passage, read } } : { status: 404, json: { error: problem } }
  }
  if (path === "/api/admin/studies" && method === "GET") {
    const { enabled, studies, thisWeekId } = server
    return { json: { enabled, studies: studies.map(toRow), thisWeekId } satisfies StudiesResponse }
  }
  if (path === "/api/admin/studies" && method === "POST") {
    const made = lesson({ ...body, slug: "made", id: (body.id as string) ?? "22222222-2222-4222-8222-222222222222", starter: (body.starter as string) ?? null })
    server.studies = [...server.studies.filter((one) => one.id !== made.id), made]
    return { json: { ok: true, id: made.id, slug: made.slug } }
  }
  const id = path.split("/").at(-1)
  const study = server.studies.find((one) => one.id === id)
  if (!study) return { status: 404, json: { error: "That lesson was deleted." } }
  if (method === "GET") return { json: { study, thisWeek: id === server.thisWeekId, reading: await readLesson(study), usedBy: server.usedBy } }
  if (method === "DELETE") {
    server.studies = server.studies.filter((one) => one !== study)
    return { json: { ok: true } }
  }
  const { updatedAt, thisWeek, ...words } = body
  if (updatedAt && updatedAt !== study.updatedAt) {
    return { status: 409, json: { error: "Another leader changed this lesson while you were writing.", code: "CHANGED", study } }
  }
  Object.assign(study, words, updatedAt && { updatedAt: "2026-12-26T09:00:00.000Z" })
  if (thisWeek !== undefined) server.thisWeekId = thisWeek ? study.id : null
  return { json: { ok: true, study } }
}

export const asLeader = (screen: React.ReactNode) =>
  render(
    <ConsoleProvider leader={{ memberId: "m1", email: "core@example.com", role: "core" }}>
      {screen}
      <Toaster />
    </ConsoleProvider>,
  )
