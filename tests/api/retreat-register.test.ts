import { describe, it, expect, vi, beforeEach } from "vitest"

// Mock the service-role client and the Google Sheets lib — no DB / network / prod.
vi.mock("@/lib/supabase-server", () => ({ createRouteHandlerClient: vi.fn() }))
vi.mock("@/lib/attend-sheets", () => ({
  pushRegistrationToSheets: vi.fn(async () => {}),
  pushAttendanceToSheets: vi.fn(async () => {}),
  pushMemberToSheets: vi.fn(async () => {}),
}))
// A retreat happening today. Which events accept sign-ups, and that walk-ins
// need a leader, is tested in tests/integration/door-and-check-in.test.ts.
vi.mock("@/lib/public-events", async () => {
  const { manilaDay } = await import("@/lib/manila")
  return {
    getPublicEvent: async (id: string) => ({
      id,
      name: "Retreat",
      day: manilaDay(),
      startTime: null,
      location: null,
      mode: "retreat",
      window: "open",
    }),
  }
})
vi.mock("@/lib/admin-auth", () => ({ requireRole: async () => ({ ok: true, session: {} }) }))

import { createRouteHandlerClient } from "@/lib/supabase-server"
import { addDays, manilaDay } from "@/lib/manila"
import { pushAttendanceToSheets, pushMemberToSheets, pushRegistrationToSheets } from "@/lib/attend-sheets"
import { POST as retreatPOST, PATCH as retreatPATCH } from "@/app/api/attend/retreat-register/route"
import { __resetRateLimit } from "@/lib/rate-limit"

interface ClientCfg {
  rpc?: { data: unknown; error: unknown }
  select?: Record<string, { data: unknown; error?: unknown }>
  insert?: Record<string, { error: unknown }>
  updateError?: unknown
  onRpc?: (fn: string, args: Record<string, unknown>) => void
  onInsert?: (table: string, payload: Record<string, unknown>) => void
  onUpdate?: (table: string, payload: Record<string, unknown>) => void
}

function makeClient(cfg: ClientCfg) {
  return {
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
      cfg.onRpc?.(fn, args)
      return cfg.rpc ?? { data: null, error: null }
    }),
    from: (table: string) => {
      const qb: Record<string, unknown> = {}
      Object.assign(qb, {
        select: () => qb,
        eq: () => qb,
        is: () => qb,
        maybeSingle: async () => cfg.select?.[table] ?? { data: null, error: null },
        insert: async (payload: Record<string, unknown>) => {
          cfg.onInsert?.(table, payload)
          return cfg.insert?.[table] ?? { error: null }
        },
        update: (payload: Record<string, unknown>) => {
          // The birthday is filed with the registration in a write of its own,
          // because its column may not exist yet. Covered by the integration
          // tests; left out here so each test sees the write it is about.
          // Same for the consent date on the member row.
          const only = Object.keys(payload).join()
          const aside = (table === "attendance" && only === "birthdate") || (table === "members" && only === "privacy_consent_at")
          if (!aside) cfg.onUpdate?.(table, payload)
          return qb
        },
        // The update chain (`await ...update().eq().eq()`) awaits the builder
        // itself, so the mock has to be thenable.
        then: (resolve: (v: { error: unknown }) => void) => resolve({ error: cfg.updateError ?? null }),
      })
      return qb
    },
  }
}

function use(cfg: ClientCfg) {
  vi.mocked(createRouteHandlerClient).mockReturnValue(makeClient(cfg) as never)
}

let ipCounter = 0
function req(body: unknown, ip?: string) {
  return new Request("http://localhost/api/attend/retreat-register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // Unique IP per request by default so the limiter never couples tests.
      "x-forwarded-for": ip ?? `10.0.0.${++ipCounter}`,
    },
    body: JSON.stringify(body),
  })
}

/** Birthdate string for someone exactly `years` old today (plus a margin day). */
function birthdateForAge(years: number): string {
  const today = manilaDay()
  return addDays(`${Number(today.slice(0, 4)) - years}${today.slice(4)}`.replace("-02-29", "-02-28"), -1)
}

const okMember = { id: "m1", first_name: "Juan", last_name: "DelaCruz", email: "juan@x.test" }

beforeEach(() => {
  vi.clearAllMocks()
  __resetRateLimit()
})

describe("POST /api/attend/retreat-register — new person", () => {
  const validBody = () => ({
    eventId: "e1",
    email: "juan@x.test",
    privacyConsent: true,
    guardianConsent: true,
    member: { first_name: "Juan", last_name: "DelaCruz", birthdate: birthdateForAge(16) },
    retreat: {
      category: "youth",
      guardian_name: "Maria DelaCruz",
      guardian_contact: "0917 000 1111",
    },
  })

  it("needs a parent's say-so from anyone under 18 on the day", async () => {
    use({})
    const { guardianConsent, ...withoutIt } = validBody()
    expect(guardianConsent).toBe(true)
    const res = await retreatPOST(req(withoutIt))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/parent or guardian/)
  })

  it("pre-registers with status='registered' and passes retreat meta to the RPC", async () => {
    let rpcArgs: Record<string, unknown> | undefined
    use({ rpc: { data: okMember, error: null }, onRpc: (_fn, args) => { rpcArgs = args } })
    const res = await retreatPOST(req(validBody()))
    expect(res.status).toBe(200)
    expect(rpcArgs!.p_status).toBe("registered")
    const meta = rpcArgs!.p_retreat as Record<string, unknown>
    expect(meta.category).toBe("youth")
    expect(meta.guardian_name).toBe("Maria DelaCruz")
  })

  it("syncs the member to Sheets but NOT an attendance line (pre-reg is not attendance)", async () => {
    use({ rpc: { data: okMember, error: null } })
    await retreatPOST(req(validBody()))
    expect(pushMemberToSheets).toHaveBeenCalledTimes(1)
    expect(pushAttendanceToSheets).not.toHaveBeenCalled()
  })

  it("rejects a missing birthday (400)", async () => {
    use({})
    const body = validBody()
    delete (body.member as Record<string, unknown>).birthdate
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/birthday/i)
  })

  it("rejects under-12 registrants (400)", async () => {
    use({})
    const body = validBody()
    body.member.birthdate = birthdateForAge(9)
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/ages 12 and up/i)
  })

  it("requires a baby photo for category 'ya' (400)", async () => {
    use({})
    const body = validBody()
    body.member.birthdate = birthdateForAge(25)
    body.retreat = { category: "ya" } as never
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/baby/i)
  })

  it("accepts YA with a baby photo URL", async () => {
    use({ rpc: { data: okMember, error: null } })
    const body = validBody()
    body.member.birthdate = birthdateForAge(25)
    body.retreat = { category: "ya", baby_photo_url: "baby-1786166356633-abc.jpeg" } as never
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(200)
  })

  it("requires guardian name + contact for minors (400)", async () => {
    use({})
    const body = validBody()
    body.retreat = { category: "youth" } as never // 16yo, no guardian
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/guardian/i)
  })

  it("does not require guardian fields for adults", async () => {
    use({ rpc: { data: okMember, error: null } })
    const body = validBody()
    body.member.birthdate = birthdateForAge(19)
    body.retreat = { category: "youth" } as never
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(200)
  })

  it("rejects missing privacy consent (400)", async () => {
    use({})
    const body = { ...validBody(), privacyConsent: false }
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(400)
  })

  it("maps a duplicate email to 409", async () => {
    use({ rpc: { data: null, error: { code: "23505", message: "dup" } } })
    const res = await retreatPOST(req(validBody()))
    expect(res.status).toBe(409)
  })
})

describe("POST /api/attend/retreat-register — existing member", () => {
  const validBody = () => ({
    eventId: "e1",
    memberId: "m1", privacyConsent: true,
    retreat: {
      birthdate: birthdateForAge(24),
      category: "ya",
      baby_photo_url: "baby-1786166356633-abc.jpeg",
    },
  })

  it("inserts an attendance row with status='registered' and never touches the member row", async () => {
    let insertTable: string | undefined
    let insertPayload: Record<string, unknown> | undefined
    use({
      select: { members: { data: { id: "m1", first_name: "Juan" } } },
      onInsert: (table, payload) => { insertTable = table; insertPayload = payload },
    })
    const res = await retreatPOST(req(validBody()))
    expect(res.status).toBe(200)
    expect(insertTable).toBe("attendance")
    expect(insertPayload!.status).toBe("registered")
    expect(insertPayload!.category).toBe("ya")
  })

  it("maps an existing attendance row to 409 (already registered)", async () => {
    use({
      select: { members: { data: { id: "m1", first_name: "Juan" } } },
      insert: { attendance: { error: { code: "23505", message: "dup" } } },
    })
    const res = await retreatPOST(req(validBody()))
    expect(res.status).toBe(409)
  })

  it("404s for an unknown memberId", async () => {
    use({ select: { members: { data: null } } })
    const res = await retreatPOST(req(validBody()))
    expect(res.status).toBe(404)
  })

  it("applies the same retreat validation (minor without guardian -> 400)", async () => {
    use({ select: { members: { data: { id: "m1", first_name: "Juan" } } } })
    const body = validBody()
    body.retreat = { birthdate: birthdateForAge(13), category: "youth" } as never
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/guardian/i)
  })
})

describe("POST /api/attend/retreat-register — self-selected core", () => {
  const body = () => ({
    eventId: "e1",
    memberId: "m1", privacyConsent: true,
    retreat: { birthdate: birthdateForAge(24), category: "ya", baby_photo_url: "baby-1786166356633-abc.jpeg" },
  })
  const plainMember = { id: "m1", first_name: "Plain", last_name: "Member", email: "p@x.test", is_youth_ya_core: false }
  const coreMember = { id: "m1", first_name: "Core", last_name: "Leader", email: "c@x.test", is_youth_ya_core: true }

  it("stores a self-declared core choice even when the (stale) roster says otherwise", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { members: { data: plainMember } },
      onInsert: (_t, p) => { payload = p },
    })
    const res = await retreatPOST(req({ ...body(), retreat: { ...body().retreat, is_core: true } }))
    expect(res.status).toBe(200)
    expect(payload!.is_core).toBe(true)
    // Age bracket is preserved alongside it — core never overwrites category.
    expect(payload!.category).toBe("ya")
  })

  it("respects a roster core leader who chooses NOT to register as core", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { members: { data: coreMember } },
      onInsert: (_t, p) => { payload = p },
    })
    const res = await retreatPOST(req(body())) // no is_core in the payload
    expect(res.status).toBe(200)
    // What they chose wins — the roster flag is only a client-side prefill.
    expect(payload!.is_core).toBe(false)
  })

  it("self-declared core NEVER touches the member record", async () => {
    const writes: string[] = []
    use({
      select: { members: { data: plainMember } },
      onInsert: (t) => { writes.push(`insert:${t}`) },
      onUpdate: (t) => { writes.push(`update:${t}`) },
    })
    const res = await retreatPOST(req({ ...body(), retreat: { ...body().retreat, is_core: true } }))
    expect(res.status).toBe(200)
    // Exactly one write, to attendance — members is read-only in this flow, so
    // a self-declared Core can never become is_youth_ya_core / is_admin.
    expect(writes).toEqual(["insert:attendance"])
  })

  it("still rejects 'core' as a category — it is a label, not an age bracket", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { members: { data: plainMember } },
      onInsert: (_t, p) => { payload = p },
    })
    const res = await retreatPOST(req({ ...body(), retreat: { ...body().retreat, category: "core" } }))
    expect(res.status).toBe(400)
    expect(payload).toBeUndefined()
  })

  it("ignores a top-level is_core — only the validated retreat block counts", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { members: { data: plainMember } },
      onInsert: (_t, p) => { payload = p },
    })
    await retreatPOST(req({ ...body(), is_core: true }))
    expect(payload!.is_core).toBe(false)
  })

  it("ignores non-boolean is_core values (no truthy coercion)", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { members: { data: plainMember } },
      onInsert: (_t, p) => { payload = p },
    })
    await retreatPOST(req({ ...body(), retreat: { ...body().retreat, is_core: "yes" } }))
    expect(payload!.is_core).toBe(false)
  })

  it("core registrants are not BLOCKED by the YA baby-photo requirement", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { members: { data: plainMember } },
      onInsert: (_t, p) => { payload = p },
    })
    const res = await retreatPOST(
      req({ ...body(), retreat: { birthdate: birthdateForAge(24), category: "ya", is_core: true } }),
    )
    expect(res.status).toBe(200)
    expect(payload!.is_core).toBe(true)
    expect(payload!.baby_photo_url).toBeNull()
  })

  it("stores a baby photo a core registrant DID upload (they play the game too)", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { members: { data: plainMember } },
      onInsert: (_t, p) => { payload = p },
    })
    const res = await retreatPOST(
      req({
        ...body(),
        retreat: {
          birthdate: birthdateForAge(24), category: "ya", is_core: true,
          baby_photo_url: "baby-1786166356700-core.jpeg",
        },
      }),
    )
    expect(res.status).toBe(200)
    expect(payload!.is_core).toBe(true)
    expect(payload!.baby_photo_url).toBeTruthy()
  })

  it("stores a baby photo for a YOUTH-aged core registrant too", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { members: { data: plainMember } },
      onInsert: (_t, p) => { payload = p },
    })
    const res = await retreatPOST(
      req({
        ...body(),
        retreat: {
          birthdate: birthdateForAge(20), category: "youth", is_core: true,
          baby_photo_url: "baby-1786166356701-young.jpeg",
        },
      }),
    )
    expect(res.status).toBe(200)
    expect(payload!.category).toBe("youth")
    expect(payload!.is_core).toBe(true)
    expect(payload!.baby_photo_url).toBeTruthy()
  })

  it("new person: passes the choice to the RPC, backstops the attendance flag, and never sends privilege flags", async () => {
    let rpcArgs: Record<string, unknown> | undefined
    const updates: Array<{ table: string; payload: Record<string, unknown> }> = []
    use({
      rpc: { data: okMember, error: null },
      onRpc: (_fn, args) => { rpcArgs = args },
      onUpdate: (table, payload) => { updates.push({ table, payload }) },
    })
    const res = await retreatPOST(
      req({
        eventId: "e1",
        email: "newcore@x.test",
        privacyConsent: true,
        // Hostile member payload: privilege flags must be stripped.
        member: {
          first_name: "New", last_name: "Core", birthdate: birthdateForAge(25),
          is_admin: true, is_youth_ya_core: true,
        },
        retreat: { category: "ya", is_core: true },
      }),
    )
    expect(res.status).toBe(200)
    expect((rpcArgs!.p_retreat as Record<string, unknown>).is_core).toBe(true)
    const sentMember = rpcArgs!.p_member as Record<string, unknown>
    expect(sentMember.is_admin).toBeUndefined()
    expect(sentMember.is_youth_ya_core).toBeUndefined()
    // The pre-migration-RPC backstop touches attendance only, never members.
    expect(updates).toEqual([{ table: "attendance", payload: { is_core: true } }])
  })

  it("new person without core does not fire the backstop update", async () => {
    const updates: string[] = []
    use({
      rpc: { data: okMember, error: null },
      onUpdate: (table) => { updates.push(table) },
    })
    const res = await retreatPOST(
      req({
        eventId: "e1",
        email: "plainnew@x.test",
        privacyConsent: true,
        member: { first_name: "Plain", last_name: "New", birthdate: birthdateForAge(25) },
        retreat: { category: "ya", baby_photo_url: "baby-1786166356633-abc.jpeg" },
      }),
    )
    expect(res.status).toBe(200)
    expect(updates).toEqual([])
  })
})

describe("POST /api/attend/retreat-register — walk-in mode (day-of)", () => {
  it("new person walk-in registers with status='attended' and pushes member + attendance to Sheets", async () => {
    let rpcArgs: Record<string, unknown> | undefined
    use({ rpc: { data: okMember, error: null }, onRpc: (_fn, args) => { rpcArgs = args } })
    const res = await retreatPOST(
      req({
        eventId: "e1",
        email: "walkin@x.test",
        privacyConsent: true,
        walkIn: true,
        member: { first_name: "Walk", last_name: "In", birthdate: birthdateForAge(20) },
        retreat: { category: "youth" },
      }),
    )
    expect(res.status).toBe(200)
    expect(rpcArgs!.p_status).toBe("attended")
    expect(pushRegistrationToSheets).toHaveBeenCalledTimes(1)
    expect(pushMemberToSheets).not.toHaveBeenCalled()
  })

  it("existing member walk-in inserts status='attended' with attended_at stamped and pushes an attendance line", async () => {
    let insertPayload: Record<string, unknown> | undefined
    use({
      select: { members: { data: { id: "m1", first_name: "Juan", last_name: "DelaCruz", email: "j@x.test" } } },
      onInsert: (_t, payload) => { insertPayload = payload },
    })
    const res = await retreatPOST(
      req({
        eventId: "e1",
        memberId: "m1", privacyConsent: true,
        walkIn: true,
        retreat: { birthdate: birthdateForAge(24), category: "ya", baby_photo_url: "baby-1786166356633-abc.jpeg" },
      }),
    )
    expect(res.status).toBe(200)
    expect(insertPayload!.status).toBe("attended")
    expect(insertPayload!.attended_at).toBeTruthy()
    expect(pushAttendanceToSheets).toHaveBeenCalledTimes(1)
  })

  it("without walkIn, existing-member insert stays 'registered' with attended_at null and no attendance push", async () => {
    let insertPayload: Record<string, unknown> | undefined
    use({
      select: { members: { data: { id: "m1", first_name: "Juan", last_name: "DelaCruz", email: "j@x.test" } } },
      onInsert: (_t, payload) => { insertPayload = payload },
    })
    const res = await retreatPOST(
      req({
        eventId: "e1",
        memberId: "m1", privacyConsent: true,
        retreat: { birthdate: birthdateForAge(24), category: "ya", baby_photo_url: "baby-1786166356633-abc.jpeg" },
      }),
    )
    expect(res.status).toBe(200)
    expect(insertPayload!.status).toBe("registered")
    expect(insertPayload!.attended_at).toBeNull()
    expect(pushAttendanceToSheets).not.toHaveBeenCalled()
  })
})

describe("PATCH /api/attend/retreat-register — fix an existing registration", () => {
  const existingRow = {
    id: "a1",
    baby_photo_url: "baby-existing.jpg",
    guardian_name: "Maria DelaCruz",
    guardian_contact: "0917 000 1111",
  }
  const patchReq = (body: unknown, ip?: string) =>
    new Request("http://localhost/api/attend/retreat-register", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": ip ?? `10.1.0.${++ipCounter}`,
      },
      body: JSON.stringify(body),
    })
  const body = () => ({
    eventId: "e1",
    memberId: "m1", privacyConsent: true,
    retreat: { birthdate: birthdateForAge(24), category: "ya" },
  })

  it("updates ONLY the retreat answers — never status, attended_at, or the member row", async () => {
    const writes: { table: string; payload: Record<string, unknown> }[] = []
    use({
      select: { attendance: { data: existingRow } },
      onUpdate: (table, payload) => { writes.push({ table, payload }) },
      onInsert: (table, payload) => { writes.push({ table, payload }) },
    })
    const res = await retreatPATCH(patchReq(body()))
    expect(res.status).toBe(200)
    expect(writes.length).toBe(1)
    expect(writes[0].table).toBe("attendance")
    // The exact field set matters: anything extra would be a way to mark
    // yourself attended (or un-attend) from a public endpoint.
    expect(Object.keys(writes[0].payload).sort()).toEqual([
      "baby_photo_url", "category", "guardian_contact", "guardian_name", "is_core",
    ])
  })

  it("KEEPS the existing photo and guardian details when the form omits them", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { attendance: { data: existingRow } },
      onUpdate: (_t, p) => { payload = p },
    })
    // A YA registrant who only wants to switch to Core sends no photo — the
    // form was never given the old one, so a blind write would erase it.
    const res = await retreatPATCH(
      patchReq({ ...body(), retreat: { ...body().retreat, is_core: true } }),
    )
    expect(res.status).toBe(200)
    expect(payload!.baby_photo_url).toBe("baby-existing.jpg")
    expect(payload!.guardian_name).toBe("Maria DelaCruz")
    expect(payload!.guardian_contact).toBe("0917 000 1111")
    expect(payload!.is_core).toBe(true)
  })

  it("replaces the photo when a new one IS supplied", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { attendance: { data: existingRow } },
      onUpdate: (_t, p) => { payload = p },
    })
    await retreatPATCH(
      patchReq({
        ...body(),
        retreat: { ...body().retreat, baby_photo_url: "baby-1786166356702-new.jpeg" },
      }),
    )
    expect(payload!.baby_photo_url).toBe("baby-1786166356702-new.jpeg")
  })

  it("lets a registrant add a photo to a Core registration that had none", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { attendance: { data: { id: "a1", baby_photo_url: null, guardian_name: null, guardian_contact: null } } },
      onUpdate: (_t, p) => { payload = p },
    })
    const res = await retreatPATCH(
      patchReq({
        ...body(),
        retreat: { ...body().retreat, is_core: true, baby_photo_url: "baby-1786166356703-late.jpeg" },
      }),
    )
    expect(res.status).toBe(200)
    expect(payload!.is_core).toBe(true)
    expect(payload!.baby_photo_url).toBe("baby-1786166356703-late.jpeg")
  })

  it("404s when there is no registration to update", async () => {
    use({ select: { attendance: { data: null } } })
    const res = await retreatPATCH(patchReq(body()))
    expect(res.status).toBe(404)
  })

  it("400s on a missing birthday, member, or event", async () => {
    use({ select: { attendance: { data: existingRow } } })
    expect((await retreatPATCH(patchReq({ ...body(), memberId: "" }))).status).toBe(400)
    expect((await retreatPATCH(patchReq({ ...body(), eventId: "" }))).status).toBe(400)
    expect((await retreatPATCH(patchReq({ ...body(), retreat: { category: "ya" } }))).status).toBe(400)
  })

  it("applies the same validation as registering ('core' is still not a category)", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { attendance: { data: existingRow } },
      onUpdate: (_t, p) => { payload = p },
    })
    const res = await retreatPATCH(
      patchReq({ ...body(), retreat: { ...body().retreat, category: "core" } }),
    )
    expect(res.status).toBe(400)
    expect(payload).toBeUndefined()
  })

  it("rejects a YA update when no photo exists and none is supplied", async () => {
    use({
      select: { attendance: { data: { id: "a1", baby_photo_url: null, guardian_name: null, guardian_contact: null } } },
    })
    const res = await retreatPATCH(patchReq(body()))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/baby/i)
  })

  it("500s cleanly when the update fails", async () => {
    use({ select: { attendance: { data: existingRow } }, updateError: { message: "boom" } })
    const res = await retreatPATCH(patchReq(body()))
    expect(res.status).toBe(500)
  })

  it("is rate limited like the register path", async () => {
    use({ select: { attendance: { data: existingRow } } })
    const ip = "10.7.7.7"
    for (let i = 0; i < 60; i++) await retreatPATCH(patchReq(body(), ip))
    const res = await retreatPATCH(patchReq(body(), ip))
    expect(res.status).toBe(429)
  })
})

describe("retreat-register — the photo value a public caller may store", () => {
  // The baby photo path arrives from an unauthenticated form and is later
  // rendered as an <img src> on admin screens and read server-side when the
  // baby-photo archive is built. Only a path our own upload route minted is
  // allowed anywhere near the column.
  const HOSTILE = "http://169.254.169.254/latest/meta-data/"

  const newPersonBody = (photo: string) => ({
    eventId: "e1",
    email: "ya@x.test",
    privacyConsent: true,
    member: { first_name: "Ana", last_name: "Reyes", birthdate: birthdateForAge(24) },
    retreat: { birthdate: birthdateForAge(24), category: "ya", baby_photo_url: photo },
  })

  it("stores a real upload path on registration", async () => {
    let args: Record<string, unknown> | undefined
    use({ rpc: { data: okMember, error: null }, onRpc: (_fn, a) => { args = a } })
    const res = await retreatPOST(req(newPersonBody("baby-1786166356633-abc.jpeg")))
    expect(res.status).toBe(200)
    expect((args!.p_retreat as Record<string, unknown>).baby_photo_url).toBe(
      "baby-1786166356633-abc.jpeg",
    )
  })

  it("refuses to register a YA whose 'photo' is an arbitrary address", async () => {
    let called = false
    use({ rpc: { data: okMember, error: null }, onRpc: () => { called = true } })
    const res = await retreatPOST(req(newPersonBody(HOSTILE)))
    // The value is dropped, so YA's required-photo rule is what rejects this —
    // nothing hostile ever reaches the database.
    expect(res.status).toBe(400)
    expect(called).toBe(false)
  })

  it("drops an arbitrary address rather than storing it, for a Core registrant", async () => {
    let args: Record<string, unknown> | undefined
    use({ rpc: { data: okMember, error: null }, onRpc: (_fn, a) => { args = a } })
    // Core's photo is optional, so this request succeeds — the point is what
    // gets written.
    const body = newPersonBody(HOSTILE)
    body.retreat = { ...body.retreat, is_core: true } as never
    const res = await retreatPOST(req(body))
    expect(res.status).toBe(200)
    expect((args!.p_retreat as Record<string, unknown>).baby_photo_url).toBeNull()
  })

  it("does not let an update overwrite a stored photo with an address", async () => {
    let payload: Record<string, unknown> | undefined
    use({
      select: { attendance: { data: { id: "a1", baby_photo_url: "baby-existing.jpg", guardian_name: null, guardian_contact: null } } },
      onUpdate: (_t, p) => { payload = p },
    })
    const res = await retreatPATCH(
      new Request("http://localhost/api/attend/retreat-register", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-forwarded-for": `10.2.0.${++ipCounter}` },
        body: JSON.stringify({
          eventId: "e1",
          memberId: "m1", privacyConsent: true,
          retreat: { birthdate: birthdateForAge(24), category: "ya", baby_photo_url: HOSTILE },
        }),
      }),
    )
    expect(res.status).toBe(200)
    // The photo already on file survives; the supplied address does not land.
    expect(payload!.baby_photo_url).toBe("baby-existing.jpg")
  })
})

describe("POST /api/attend/retreat-register — rate limiting", () => {
  it("lets a full hall through on one Wi-Fi, then says to wait", async () => {
    use({})
    const ip = "10.9.9.9"
    for (let i = 0; i < 60; i++) {
      expect((await retreatPOST(req({ eventId: "" }, ip))).status).toBe(400)
    }
    const res = await retreatPOST(req({ eventId: "" }, ip))
    expect(res.status).toBe(429)
    expect(res.headers.get("Retry-After")).toBeTruthy()
  })
})
