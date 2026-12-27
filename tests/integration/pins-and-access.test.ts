import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, jar, reply, request, startApp, withId } from "./app"
import { decodeSession, encodeSession } from "@/lib/admin-session"
import { addDays } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as me } from "@/app/api/admin/me/route"
import { POST as confirmPin } from "@/app/api/admin/confirm-pin/route"
import { GET as people } from "@/app/api/admin/members/route"
import { GET as person, PATCH as changePerson, DELETE as deletePerson } from "@/app/api/admin/members/[id]/route"
import { POST as invite } from "@/app/api/admin/invite/route"
import { POST as openProfile, PUT as saveProfile } from "@/app/api/attend/profile/route"
import { POST as setupPin } from "@/app/api/attend/pin-setup/route"
import { POST as changePin } from "@/app/api/attend/change-pin/route"

const app = startApp()
const ADMIN = { email: "admin@example.com", pin: "2468" }
const CORE = { email: "core@example.com", pin: "1357" }

const signIn = async (who: { email: string; pin: string }, ip?: string) => reply(await login(request("POST", who, { ip })))
const member = async (where: string) =>
  (await app.sql<{ id: string; email: string; birthdate: string; contact_number: string; pin: string }>(
    `select id, email, birthdate::text, contact_number, pin from members where ${where} order by email limit 1`,
  ))[0]

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("the shared starter PIN", () => {
  it("no longer opens anyone's profile", async () => {
    const victim = await member("pin = '1234' and not is_guest and birthdate is not null")
    const { status, body } = await reply(await openProfile(request("POST", { memberId: victim.id, pin: "1234" })))
    expect(status).toBe(409)
    expect(body.code).toBe("PIN_NOT_SET")
    expect(JSON.stringify(body)).not.toContain(victim.email)
  })

  it("no longer lets a stranger take over an account", async () => {
    const victim = await member("pin = '1234' and not is_guest")
    const { status } = await reply(
      await changePin(request("POST", { memberId: victim.id, currentPin: "1234", newPin: "9182" })),
    )
    expect(status).toBe(409)
    expect((await member(`id = '${victim.id}'`)).pin).toBe("1234")
  })
})

describe("choosing a PIN for the first time", () => {
  // Each test uses its own person: being locked out by one must not leak into the next.
  const fresh = () => member("email = 'sofia.manalo@example.com' and pin = '1234'")

  it("asks for what's on file, without saying what it is", async () => {
    const who = await fresh()
    const { body } = await reply(await setupPin(request("POST", { memberId: who.id })))
    expect(body).toEqual({ needed: true, asks: ["birthdate", "mobile"], askLeader: false })
  })

  it("refuses a wrong birthday or number, and blocks guessing", async () => {
    const who = await fresh()
    const guess = (birthdate: string, mobileLast4: string) =>
      setupPin(request("POST", { memberId: who.id, birthdate, mobileLast4, newPin: "4829" }))
    const last4 = who.contact_number.slice(-4)
    expect((await guess("1999-09-09", last4)).status).toBe(403)
    expect((await guess(who.birthdate, "0000")).status).toBe(403)
    for (let i = 0; i < 3; i++) await guess("1999-09-09", "0000")
    // Even the right answers are refused once someone has been guessing.
    expect((await guess(who.birthdate, last4)).status).toBe(429)
  })

  it("refuses an easy PIN", async () => {
    const who = await member("email = 'alyssa.concepcion@example.com'")
    const { status, body } = await reply(
      await setupPin(request("POST", { memberId: who.id, birthdate: who.birthdate, mobileLast4: who.contact_number.slice(-4), newPin: "1111" })),
    )
    expect(status).toBe(400)
    expect(body.error).toMatch(/too easy/)
  })

  it("works with the right answers, once, and the new PIN opens the profile", async () => {
    const who = await member("email = 'alyssa.concepcion@example.com'")
    const answers = { memberId: who.id, birthdate: who.birthdate, mobileLast4: who.contact_number.slice(-4) }
    expect((await setupPin(request("POST", { ...answers, newPin: "4829" }))).status).toBe(200)
    expect((await member(`id = '${who.id}'`)).pin).toMatch(/^\$2/) // hashed, not stored as typed

    const { status, body } = await reply(await openProfile(request("POST", { memberId: who.id, pin: "4829" })))
    expect(status).toBe(200)
    expect(body.member.email).toBe(who.email)
    expect(body.member).not.toHaveProperty("pin")

    // Knowing someone's birthday doesn't let you replace a PIN they chose.
    expect((await setupPin(request("POST", { ...answers, newPin: "7351" }))).status).toBe(409)
  })

  it("puts right a birthday the old app saved a day early, and marks it as confirmed", async () => {
    const who = await member("pin = '1234' and birthdate is not null and contact_number is not null and not is_youth_ya_core and not is_guest")
    await app.sql("update members set privacy_consent_at = null, updated_at = created_at where id = $1", [who.id])
    const real = addDays(who.birthdate, 1)
    const answer = (birthdate: string) =>
      setupPin(request("POST", { memberId: who.id, birthdate, mobileLast4: who.contact_number.slice(-4), newPin: "4829" }))
    expect((await answer(addDays(who.birthdate, 2))).status).toBe(403)
    expect((await answer(real)).status).toBe(200)
    const [row] = await app.sql("select birthdate::text, updated_at > created_at as confirmed from members where id = $1", [who.id])
    expect(row).toEqual({ birthdate: real, confirmed: true })
  })

  it("sends leaders to an admin instead: their PIN opens the console", async () => {
    const leader = await member("is_youth_ya_core and not is_admin and email <> 'core@example.com'")
    await app.sql("update members set pin = '1234' where id = $1", [leader.id])
    const { body } = await reply(await setupPin(request("POST", { memberId: leader.id })))
    expect(body).toEqual({ needed: true, asks: [], askLeader: true })
    const attempt = await setupPin(
      request("POST", { memberId: leader.id, birthdate: leader.birthdate, mobileLast4: leader.contact_number.slice(-4), newPin: "4829" }),
    )
    expect(attempt.status).toBe(403)
  })
})

describe("guessing PINs", () => {
  it("is cut off per person, from any number of addresses", async () => {
    const target = await member("email = 'marco.salonga@example.com' and pin <> '1234'")
    const statuses: number[] = []
    for (let i = 0; i < 12; i++) {
      __resetRateLimit() // a different server each time: only the database remembers
      statuses.push((await openProfile(request("POST", { memberId: target.id, pin: "0101" }))).status)
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401))
    expect(statuses.slice(10)).toEqual([429, 429])
  })

  it("is cut off at the leader sign-in too", async () => {
    const statuses: number[] = []
    for (let i = 0; i < 10; i++) {
      __resetRateLimit()
      statuses.push((await signIn({ email: "bea.santiago@example.com", pin: "0101" })).status)
    }
    expect(statuses.filter((status) => status === 429).length).toBeGreaterThan(0)
  })

  /** Fifteen minutes on, at another server. A day's count goes on. */
  async function later() {
    __resetRateLimit()
    await app.sql("update auth_throttle set window_ends_at = now() where window_ends_at < now() + interval '1 hour'")
  }
  /** Forty wrong ones, as fast as it lets anybody. */
  async function guessAllDay(guess: () => Promise<{ status: number }>) {
    await app.sql("delete from auth_throttle")
    for (let i = 0; i < 40; i++) {
      if (i % 8 === 0) await later()
      expect((await guess()).status).toBe(401)
    }
    await later()
  }

  it("is over for the day after forty tries, until an admin gives them another", async () => {
    const who = await member("email = 'marco.salonga@example.com'")
    await app.sql("update members set pin = '7351' where id = $1", [who.id])
    const open = async (pin: string) => reply(await openProfile(request("POST", { memberId: who.id, pin })))
    await guessAllDay(() => open("0101"))
    // Even the right one.
    expect(await open("7351")).toEqual({ status: 429, body: { error: "Too many tries. Please wait 24 hours, or ask a leader for a new PIN." } })

    await signIn(ADMIN)
    const { body } = await reply(await changePerson(request("PATCH", { action: "resetPin" }), withId(who.id)))
    expect((await open(body.pin)).status).toBe(200)
  })

  it("is over for the day at the leader sign-in, and in the console, in the same way", async () => {
    const core = await member(`email = '${CORE.email}'`)
    await signIn(CORE)
    const phone = cookieValue("ctj_admin")!
    const instead = "Too many tries. Please wait 24 hours, or ask an admin for a new PIN."
    const confirm = (pin: string) => confirmPin(request("POST", { pin }))

    await guessAllDay(() => signIn({ email: CORE.email, pin: "0101" }))
    expect(await signIn(CORE)).toEqual({ status: 429, body: { error: instead } })
    await guessAllDay(() => confirm("0101"))
    expect(await reply(await confirm(CORE.pin))).toEqual({ status: 429, body: { error: instead } })

    clearCookies()
    await signIn(ADMIN)
    const { body } = await reply(await changePerson(request("PATCH", { action: "resetPin" }), withId(core.id)))
    expect((await signIn({ email: CORE.email, pin: body.pin })).status).toBe(200)
    expect((await confirm(body.pin)).status).toBe(200)
    await app.sql("update members set pin = $1 where id = $2", [CORE.pin, core.id])
    jar.set("ctj_admin", phone)
  })

  it("starts from nothing again once they get it right", async () => {
    const who = await member("email = 'marco.salonga@example.com'")
    await app.sql("update members set pin = '7351' where id = $1", [who.id])
    await app.sql("delete from auth_throttle")
    const open = (pin: string) => openProfile(request("POST", { memberId: who.id, pin }))
    await open("0101")
    expect((await open("7351")).status).toBe(200)
    expect(await app.sql("select key from auth_throttle where key like 'pin:%' or key like 'pin-day:%'")).toEqual([])
  })
})

describe("leader sign-in", () => {
  it("lets leaders in, with either length of PIN", async () => {
    expect(await signIn(ADMIN)).toMatchObject({ status: 200, body: { role: "admin" } })
    expect(await signIn(CORE)).toMatchObject({ status: 200, body: { role: "core" } })
  })

  it("answers a member, a stranger and a wrong PIN with the same words", async () => {
    const asMember = await signIn({ email: "hannah.pascual@example.com", pin: "4321" })
    const asStranger = await signIn({ email: "nobody@example.com", pin: "4321" })
    const wrongPin = await signIn({ email: ADMIN.email, pin: "9999" })
    expect(asMember).toEqual(asStranger)
    expect(wrongPin).toEqual(asStranger)
    expect(asStranger.status).toBe(401)
  })
})

describe("taking access away", () => {
  it("works on the very next request, not in two weeks", async () => {
    await signIn(CORE)
    expect((await people()).status).toBe(200)
    await app.sql("update members set is_youth_ya_core = false where email = $1", [CORE.email])
    expect((await people()).status).toBe(403)
    expect((await reply(await me(request("GET")))).body).toEqual({ authenticated: false })
    await app.sql("update members set is_youth_ya_core = true where email = $1", [CORE.email])
  })

  it("signs out a phone when its PIN is reset by an admin", async () => {
    await signIn(CORE)
    const stolen = cookieValue("ctj_admin")!
    await signIn(ADMIN)
    const core = await member(`email = '${CORE.email}'`)
    const { status, body } = await reply(await changePerson(request("PATCH", { action: "resetPin" }), withId(core.id)))
    expect(status).toBe(200)
    expect(body.pin).toMatch(/^\d{6}$/) // random, shown once; never 1234

    jar.set("ctj_admin", stolen)
    expect((await people()).status).toBe(403)
    expect((await signIn({ email: CORE.email, pin: body.pin })).status).toBe(200)
    await app.sql("update members set pin = $1 where id = $2", [CORE.pin, core.id])
  })

  it("does not accept a cookie from before sessions were tied to a PIN", async () => {
    await signIn(ADMIN)
    const { pinMark, ...old } = decodeSession(cookieValue("ctj_admin"))!
    expect(pinMark).toBeTruthy()
    jar.set("ctj_admin", encodeSession(old))
    expect((await people()).status).toBe(403)
  })

  it("never leaves the console without an admin", async () => {
    await signIn(ADMIN)
    const admin = await member(`email = '${ADMIN.email}'`)
    const { status, body } = await reply(
      await changePerson(request("PATCH", { action: "toggleAdmin", value: false }), withId(admin.id)),
    )
    expect(status).toBe(409)
    expect(body.error).toMatch(/only admin/)
    expect((await deletePerson(request("DELETE"), withId(admin.id))).status).toBe(409)
  })
})

describe("personal details need a recent PIN", () => {
  const age = (hours: number) => {
    const session = decodeSession(cookieValue("ctj_admin"))!
    jar.set("ctj_admin", encodeSession({ ...session, pinAt: session.pinAt! - hours * 3600 }))
  }

  it("opens the list but not the details on a phone left signed in", async () => {
    await signIn(CORE)
    age(13)
    const someone = await member("email = 'hannah.pascual@example.com'")
    expect((await people()).status).toBe(200)
    const { status, body } = await reply(await person(request("GET"), withId(someone.id)))
    expect(status).toBe(401)
    expect(body.code).toBe("PIN_NEEDED")

    expect((await confirmPin(request("POST", { pin: "0000" }))).status).toBe(401)
    expect((await confirmPin(request("POST", { pin: CORE.pin }))).status).toBe(200)
    expect((await person(request("GET"), withId(someone.id))).status).toBe(200)
  })

  it("keeps contact details out of the people list altogether", async () => {
    await signIn(ADMIN)
    const { body } = await reply(await people())
    const text = JSON.stringify(body)
    const someone = await member("email = 'hannah.pascual@example.com'")
    expect(body.people.length).toBeGreaterThan(40)
    expect(text).not.toContain(someone.contact_number)
    expect(text).not.toContain(someone.email)
    expect(text).not.toContain(someone.birthdate)
    expect(text).not.toContain("Sampaguita St.")
    expect(text).not.toMatch(/"pin":/)
  })
})

describe("inviting a leader", () => {
  it("asks before giving an existing member access, and then the PIN they had is over", async () => {
    await signIn(ADMIN)
    const kid = await member("email = 'kyla.evangelista@example.com'")
    // Hers, and her friends know it. Or a friend chose it: her birthday and the end of her number are enough.
    await app.sql("update members set pin = '7351' where id = $1", [kid.id])

    const first = await reply(await invite(request("POST", { email: kid.email, role: "core" })))
    expect(first.status).toBe(409)
    expect(first.body).toMatchObject({ code: "EXISTS", person: { name: "Kyla Evangelista", age: expect.any(Number), leads: false } })
    const [{ is_youth_ya_core }] = await app.sql("select is_youth_ya_core from members where id = $1", [kid.id])
    expect(is_youth_ya_core).toBe(false)

    const second = await reply(await invite(request("POST", { email: kid.email, role: "core", confirm: true })))
    expect(second).toMatchObject({ status: 200, body: { pin: expect.stringMatching(/^\d{6}$/) } })
    expect((await signIn({ email: kid.email, pin: "7351" })).status).toBe(401)
    expect((await openProfile(request("POST", { memberId: kid.id, pin: "7351" }))).status).toBe(401)
    expect((await signIn({ email: kid.email, pin: second.body.pin })).status).toBe(200)

    // From core leader to admin, it's a leader's PIN already.
    await signIn(ADMIN)
    const asked = await reply(await invite(request("POST", { email: kid.email, role: "admin" })))
    expect(asked.body.person).toMatchObject({ leads: true })
    const third = await reply(await invite(request("POST", { email: kid.email, role: "admin", confirm: true })))
    expect(third).toMatchObject({ status: 200, body: { pin: null } })
    expect((await signIn({ email: kid.email, pin: second.body.pin })).body).toMatchObject({ role: "admin" })
    await app.sql("update members set is_youth_ya_core = false, is_admin = false where id = $1", [kid.id])
  })

  it("does the same from their own page", async () => {
    await signIn(ADMIN)
    const who = await member("email = 'marco.salonga@example.com'")
    await app.sql("update members set pin = '7351' where id = $1", [who.id])
    const give = async (action: string) => (await reply(await changePerson(request("PATCH", { action, value: true }), withId(who.id)))).body
    const { pin } = await give("toggleCore")
    expect(pin).toMatch(/^\d{6}$/)
    expect(await give("toggleAdmin")).toEqual({ ok: true })
    expect((await signIn({ email: who.email, pin: "7351" })).status).toBe(401)
    expect((await signIn({ email: who.email, pin })).body).toMatchObject({ role: "admin" })
    await app.sql("update members set is_youth_ya_core = false, is_admin = false where id = $1", [who.id])
  })

  it("gives someone new a random PIN that works", async () => {
    await signIn(ADMIN)
    const { body } = await reply(
      await invite(request("POST", { email: "new.leader@example.com", role: "core", firstName: "New", lastName: "Leader" })),
    )
    expect(body.pin).toMatch(/^\d{6}$/)
    expect((await signIn({ email: "new.leader@example.com", pin: body.pin })).status).toBe(200)
  })

  it("is for admins only", async () => {
    await signIn(CORE)
    expect((await invite(request("POST", { email: "x@example.com", role: "core" }))).status).toBe(403)
  })
})

describe("a member's own profile", () => {
  it("can't be used to grant access, or to point a leader's screen at a stranger's image", async () => {
    const who = await member("email = 'joshua.magno@example.com'")
    await app.sql("update members set pin = '7351' where id = $1", [who.id])
    const { status, body } = await reply(
      await saveProfile(
        request("PUT", {
          memberId: who.id,
          pin: "7351",
          member: {
            first_name: "Joshua",
            nickname: "  Josh  ",
            is_admin: true,
            is_youth_ya_core: true,
            completed_grand_day: false,
            email: "hacker@example.com",
            photo_url: "http://tracker.example.com/pixel.gif",
          },
        }),
      ),
    )
    expect(status).toBe(200)
    expect(body.member.nickname).toBe("Josh")
    const [row] = await app.sql("select email, is_admin, is_youth_ya_core, photo_url from members where id = $1", [who.id])
    expect(row).toMatchObject({ email: who.email, is_admin: false, is_youth_ya_core: false })
    expect(row.photo_url ?? "").not.toContain("tracker")
  })

  it("deletes the old picture when it is removed", async () => {
    const who = await member("photo_url = 'photo-demo-6.svg'")
    await app.sql("update members set pin = '7351' where id = $1", [who.id])
    expect(await app.hasPhoto("photo-demo-6.svg")).toBe(true)
    await saveProfile(request("PUT", { memberId: who.id, pin: "7351", member: { photo_url: null } }))
    expect(await app.hasPhoto("photo-demo-6.svg")).toBe(false)
  })
})

describe("erasing someone", () => {
  it("takes their retreat baby photo with it", async () => {
    await signIn(ADMIN)
    const [who] = await app.sql<{ id: string; photo: string }>(
      `select m.id, a.baby_photo_url as photo from members m join attendance a on a.member_id = m.id
        where a.baby_photo_url is not null and not m.is_youth_ya_core limit 1`,
    )
    expect(await app.hasPhoto(who.photo)).toBe(true)
    expect((await deletePerson(request("DELETE"), withId(who.id))).status).toBe(200)
    expect(await app.hasPhoto(who.photo)).toBe(false)
    expect(await app.sql("select 1 from attendance where member_id = $1", [who.id])).toEqual([])
    const [log] = await app.sql("select action, subject_id, leader_name from leader_log order by created_at desc limit 1")
    expect(log).toEqual({ action: "delete_member", subject_id: who.id, leader_name: ADMIN.email })
  })
})
