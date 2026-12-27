import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, codeInTheLast, cookieValue, jar, reply, request, startApp, withId } from "./app"
import { decodeSession, encodeSession, SESSION_COOKIE } from "@/lib/admin-session"
import { SENT_COOKIE } from "@/lib/code-sent"
import { __resetRateLimit } from "@/lib/rate-limit"
import { CODE_COOKIE } from "@/lib/sign-in-code"
import { POST as confirmPin } from "@/app/api/admin/confirm-pin/route"
import { POST as askMine, PUT as typeMine } from "@/app/api/admin/confirm-pin/code/route"
import { GET as readLog } from "@/app/api/admin/log/route"
import { POST as signInWithPin } from "@/app/api/admin/login/route"
import { POST as ask, PUT as type } from "@/app/api/admin/login/code/route"
import { GET as me } from "@/app/api/admin/me/route"
import { GET as people } from "@/app/api/admin/members/route"
import { GET as person, PATCH as changePerson } from "@/app/api/admin/members/[id]/route"
import { POST as choosePin } from "@/app/api/admin/new-pin/route"
import { POST as changePin } from "@/app/api/attend/change-pin/route"

/** Signing in with six digits from an email, through a mail server that really gets the mail. */
const app = startApp({ mail: true })
const PAOLO = "core@example.com"
const MINUTE = 60_000

/** Codes go out after the answer, so wait for it. */
async function codeFrom(sending: () => Promise<Response>): Promise<string> {
  const before = app.letters().length
  expect((await sending()).status).toBe(200)
  await vi.waitFor(() => expect(app.letters().length).toBe(before + 1))
  return codeInTheLast(app)
}
const askFor = (email: string, ip?: string) => ask(request("POST", { email }, { ip }))
const codeFor = (email: string) => codeFrom(() => askFor(email))
const typeIn = async (code: string, ip?: string) => reply(await type(request("PUT", { code }, { ip })))
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0")

const idOf = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
const openHannah = async () => (await person(request("GET"), withId(await idOf("hannah.pascual@example.com")))).status
const cookies = () => ({ code: cookieValue(CODE_COOKIE), session: cookieValue(SESSION_COOKIE) })
const inside = (token: string) => JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString())

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  // Each test has its own evening: codes asked for in one don't count in the next.
  await app.sql("delete from auth_throttle")
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("a leader", () => {
  it("gets six digits by email, and is in", async () => {
    const code = await codeFor("  Core@Example.com ")
    const letter = app.letters().at(-1)!
    expect(letter).toMatchObject({ to: PAOLO, subject: "Your CTJ Marikina code", from: "CTJ Marikina <ctj.marikina@example.com>" })
    expect(letter.text).toMatch(/It works for 10 minutes, and only in the browser where you asked for it\./)
    expect(letter.html).toContain(`>${code}<`)
    // A phone shows the start of it on its lock screen, to whoever sits next to it.
    const onTheLockScreen = (text: string) => text.replace(/<[^>]+>/g, "").trim().slice(0, 150)
    for (const text of [letter.text, letter.html]) expect(onTheLockScreen(text)).not.toMatch(/\d{6}/)

    expect(await typeIn(code)).toEqual({ status: 200, body: { ok: true, role: "core" } })
    expect((await people()).status).toBe(200)
    // As good as a PIN typed just now, for twelve hours.
    expect(await openHannah()).toBe(200)
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 13 * 60 * MINUTE })
    expect(await openHannah()).toBe(401)
    // The page has nothing to come back to.
    expect([cookieValue(CODE_COOKIE), cookieValue(SENT_COOKIE)]).toEqual([undefined, undefined])
  })

  it("can type it with a space in it, or paste it with something around it", async () => {
    const code = await codeFor(PAOLO)
    expect((await typeIn(`${code.slice(0, 3)} ${code.slice(3)}`)).status).toBe(200)
    expect((await typeIn(`Code: ${await codeFor(PAOLO)}.`)).status).toBe(200)
  })

  it("uses the newest one: another code ends the one before", async () => {
    const first = await codeFor(PAOLO)
    const second = await codeFor(PAOLO)
    if (first !== second) expect(await typeIn(first)).toEqual({ status: 401, body: { error: "That's not it. Check the newest email." } })
    expect((await typeIn(second)).status).toBe(200)
  })
})

describe("a code", () => {
  it("works once", async () => {
    const code = await codeFor(PAOLO)
    const { code: asked } = cookies()
    expect((await typeIn(code)).status).toBe(200)
    // Somebody kept a copy of the cookie, and saw the email.
    clearCookies()
    jar.set(CODE_COOKIE, asked!)
    __resetRateLimit()
    expect(await typeIn(code)).toMatchObject({ status: 410, body: { code: "NEW_CODE", error: expect.stringContaining("used already") } })
    expect(cookies().session).toBeUndefined()
  })

  it("works only in the browser that asked for it", async () => {
    const code = await codeFor(PAOLO)
    clearCookies()
    expect(await typeIn(code)).toMatchObject({ status: 410, body: { code: "NEW_CODE" } })
    // Not beside someone else's cookie either.
    await askFor("nobody@example.com")
    expect((await typeIn(code)).status).toBe(401)
  })

  it("stops after ten minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    const start = Date.now()
    const code = await codeFor(PAOLO)
    vi.setSystemTime(start + 10 * MINUTE + 1000)
    expect(await typeIn(code)).toMatchObject({ status: 410, body: { error: "That code is too old. Ask for a new one." } })
    vi.setSystemTime(start + 9 * MINUTE)
    expect((await typeIn(code)).status).toBe(200)
  })

  it("can be tried five times, and the right one is too late after that", async () => {
    const code = await codeFor(PAOLO)
    const answers = []
    for (let i = 0; i < 5; i++) {
      __resetRateLimit() // a different server each time: only the database remembers
      answers.push(await typeIn(wrong(code)))
    }
    expect(answers.map(({ status }) => status)).toEqual([401, 401, 401, 401, 410])
    expect(answers[4].body).toMatchObject({ code: "NEW_CODE", error: "That's not it, and it was the last try. Ask for a new code." })
    __resetRateLimit()
    expect((await typeIn(code)).status).toBe(410)
    expect(cookies().session).toBeUndefined()
  })

  it("can't be guessed a hundred at a time", async () => {
    const code = await codeFor(PAOLO)
    const { code: asked } = cookies()
    const answers = await Promise.all(Array.from({ length: 40 }, () => typeIn(wrong(code))))
    expect(answers.filter(({ status }) => status === 401).length).toBeLessThanOrEqual(5)
    expect(answers.some(({ status }) => status === 200)).toBe(false)
    jar.set(CODE_COOKIE, asked!)
    expect((await typeIn(code)).status).toBe(410)
  })

  it("can't be read out of the cookie, or changed in it", async () => {
    const code = await codeFor(PAOLO)
    const asked = cookies().code!
    expect(Object.keys(inside(asked)).sort()).toEqual(["email", "mark", "nonce", "until"])
    expect(JSON.stringify(inside(asked))).not.toContain(code)
    const [payload, signature] = asked.split(".")
    const later = Buffer.from(JSON.stringify({ ...inside(asked), nonce: "fresh" })).toString("base64url")
    jar.set(CODE_COOKIE, `${later}.${signature}`)
    expect((await typeIn(code)).status).toBe(410)
    // It isn't a sign-in either.
    expect(payload).toBeTruthy()
    expect(decodeSession(asked)).toBeNull()
  })

  it("is no use to someone who stopped being a leader since they asked", async () => {
    const code = await codeFor(PAOLO)
    await app.sql("update members set is_youth_ya_core = false where email = $1", [PAOLO])
    expect((await typeIn(code)).status).toBe(401)
    expect(cookies().session).toBeUndefined()
    await app.sql("update members set is_youth_ya_core = true where email = $1", [PAOLO])
  })

  it("is no use at the old address once an admin has changed it, whoever has that address now", async () => {
    const code = await codeFor(PAOLO)
    await app.sql("update members set email = 'paolo.new@example.com' where email = $1", [PAOLO])
    expect((await typeIn(code)).status).toBe(401)
    await app.sql("update members set email = $1 where email = 'bea.santiago@example.com'", [PAOLO])
    expect((await typeIn(code)).status).toBe(401)
    await app.sql("update members set email = 'bea.santiago@example.com' where email = $1", [PAOLO])
    await app.sql("update members set email = $1 where email = 'paolo.new@example.com'", [PAOLO])
  })
})

describe("a stranger", () => {
  const EMAILS = { leader: PAOLO, member: "hannah.pascual@example.com", nobody: "nobody@example.com" }

  /** Everything that comes back, with what's random in it blanked out. */
  async function everything(email: string, sending = () => askFor(email)) {
    clearCookies()
    const response = await sending()
    const asked = cookieValue(CODE_COOKIE)
    return {
      status: response.status,
      headers: [...response.headers],
      body: (await response.text()).replaceAll(email, "(email)"),
      cookie: asked && Object.fromEntries(Object.entries(inside(asked)).map(([key, value]) => [key, key === "email" ? value === email : String(value).length])),
      sent: cookieValue(SENT_COOKIE)?.replace(/^\d+/, "(when)").replace(email, "(email)"),
    }
  }

  it("can't tell a leader's email from a member's or nobody's, and only the leader gets mail", async () => {
    const before = app.letters().length
    const [leader, member, nobody] = [await everything(EMAILS.leader), await everything(EMAILS.member), await everything(EMAILS.nobody)]
    expect(leader).toMatchObject({ status: 200, body: '{"ok":true}', cookie: { email: true }, sent: "(when) (email)" })
    expect(member).toEqual(leader)
    expect(nobody).toEqual(leader)
    await vi.waitFor(() => expect(app.letters().length).toBe(before + 1))
    expect(app.letters().at(-1)!.to).toBe(EMAILS.leader)
  })

  it("can't tell by typing codes, right up to the last try", async () => {
    const guesses = async (email: string) => {
      clearCookies()
      const code = email === EMAILS.leader ? await codeFor(email) : (await askFor(email), "123456")
      const answers = []
      for (let i = 0; i < 6; i++) answers.push(await typeIn(wrong(code)))
      return answers
    }
    const leader = await guesses(EMAILS.leader)
    expect(await guesses(EMAILS.member)).toEqual(leader)
    expect(await guesses(EMAILS.nobody)).toEqual(leader)
  })

  it("can't tell by asking until it's refused", async () => {
    const asks = async (email: string) => {
      const answers = []
      for (let i = 0; i < 6; i++) answers.push((await askFor(email)).status)
      return answers
    }
    expect(await asks(EMAILS.leader)).toEqual([200, 200, 200, 200, 200, 429])
    expect(await asks(EMAILS.nobody)).toEqual([200, 200, 200, 200, 200, 429])
  })

  it("can't tell while no email gets through, because that's found out for everybody", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    // A minute ago it worked. That isn't taken for granted for longer.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 2 * MINUTE })
    const works = process.env.MAIL_URL!
    vi.stubEnv("MAIL_URL", works.replace("demo:demo", "demo:changed"))
    const leader = await everything(EMAILS.leader)
    expect(leader).toMatchObject({ status: 503, body: '{"error":"We can\'t send emails right now. Use your PIN, or ask an admin."}', cookie: undefined })
    expect(await everything(EMAILS.member)).toEqual(leader)
    expect(await everything(EMAILS.nobody)).toEqual(leader)
    vi.stubEnv("MAIL_URL", works)
    // The reason is in the log, and nobody's address.
    expect(log).toHaveBeenCalledWith("email failed (password):", expect.stringContaining("Username and Password not accepted"))
    expect(JSON.stringify(log.mock.calls)).not.toContain("@")
  })
})

describe("asking and guessing without end", () => {
  it("stops at fifteen codes a day for one inbox, and says so in hours", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    const statuses: number[] = []
    for (let i = 0; i < 15; i++) {
      // Another half hour each time, so that only the day is in the way.
      await app.sql("delete from auth_throttle where key like 'code:%'")
      __resetRateLimit()
      statuses.push((await askFor("nobody@example.com")).status)
    }
    expect(statuses).toEqual(Array(15).fill(200))
    await app.sql("delete from auth_throttle where key like 'code:%'")
    expect(await reply(await askFor("nobody@example.com"))).toEqual({
      status: 429,
      body: { error: "Too many codes. Please wait 24 hours, or ask an admin for a new PIN." },
    })
  })

  it("leaves one way in when somebody has used up a leader's PIN and codes for the day, and says which", async () => {
    // A day of guessing, without waiting for it: each count stands one short of the last.
    const useUp = (scope: string, tries: number) =>
      app.sql("update auth_throttle set hits = $2, window_ends_at = now() + interval '20 hours' where key like $1", [`${scope}:%`, tries])
    await signInWithPin(request("POST", { email: PAOLO, pin: "0000" }))
    await askFor(PAOLO)
    await useUp("login-day", 40)
    await useUp("code-day", 15)

    const withPin = (pin: string) => signInWithPin(request("POST", { email: PAOLO, pin }))
    expect((await reply(await withPin("1357"))).body.error).toBe("Too many tries. Please wait 20 hours, or sign in with a code.")
    expect((await reply(await askFor(PAOLO))).body.error).toBe("Too many codes. Please wait 20 hours, or ask an admin for a new PIN.")

    await signInWithPin(request("POST", { email: "admin@example.com", pin: "2468" }))
    const { body } = await reply(await changePerson(request("PATCH", { action: "resetPin" }), withId(await idOf(PAOLO))))
    clearCookies()
    expect((await withPin(body.pin)).status).toBe(200)
    await app.sql("update members set pin = '1357' where email = $1", [PAOLO])
  })

  it("leaves a leader's own phone alone, whatever strangers do with their email", async () => {
    // Paolo has signed in here once, and out again.
    expect((await signInWithPin(request("POST", { email: PAOLO, pin: "1357" }))).status).toBe(200)
    const known = cookieValue("ctj_known")!
    expect(JSON.stringify(inside(known))).not.toContain(PAOLO)
    clearCookies()
    const church = "203.0.113.70"
    const [pin, code] = [(pin: string) => signInWithPin(request("POST", { email: PAOLO, pin }, { ip: church })), () => askFor(PAOLO, church)]
    // Somebody on the church Wi-Fi who knows his email.
    for (let i = 0; i < 40; i++) await pin("0000")
    for (let i = 0; i < 40; i++) await code()
    expect([(await pin("1357")).status, (await code()).status]).toEqual([429, 429])

    // His phone has tries of its own.
    jar.set("ctj_known", known)
    expect((await pin("0000")).status).toBe(401)
    expect((await pin("1357")).status).toBe(200)
    const sent = await codeFrom(code)
    expect((await typeIn(sent, church)).status).toBe(200)
    // And that lets him in on another one again, where he has never been.
    clearCookies()
    expect((await signInWithPin(request("POST", { email: PAOLO, pin: "1357" }))).status).toBe(200)
  })

  it("starts afresh on that phone too, once an admin has given them a new PIN", async () => {
    const withPin = (pin: string) => signInWithPin(request("POST", { email: PAOLO, pin }))
    await withPin("1357")
    const phone = cookieValue("ctj_known")!
    // He has forgotten it, and tries whatever comes to mind.
    for (let i = 0; i < 9; i++) await withPin("0000")
    expect((await withPin("1357")).status).toBe(429)
    clearCookies()
    await signInWithPin(request("POST", { email: "admin@example.com", pin: "2468" }))
    const { body } = await reply(await changePerson(request("PATCH", { action: "resetPin" }), withId(await idOf(PAOLO))))
    clearCookies()
    jar.set("ctj_known", phone)
    expect((await withPin(body.pin)).status).toBe(200)
    await app.sql("update members set pin = '1357' where email = $1", [PAOLO])
  })

  it("gives that phone no more tries than any other, and none for anyone else's email", async () => {
    await signInWithPin(request("POST", { email: PAOLO, pin: "1357" }))
    const tries = async (email: string) => {
      const statuses: number[] = []
      for (let i = 0; i < 9; i++) statuses.push((await signInWithPin(request("POST", { email, pin: "0000" }))).status)
      return statuses
    }
    const eight = [...Array(8).fill(401), 429]
    expect(await tries(PAOLO)).toEqual(eight)
    expect(await tries("admin@example.com")).toEqual(eight)
    // The other leader's are used up everywhere: this phone only knows Paolo.
    clearCookies()
    expect((await signInWithPin(request("POST", { email: "admin@example.com", pin: "2468" }))).status).toBe(429)
    // One that somebody made up says nothing.
    jar.set("ctj_known", `${Buffer.from(JSON.stringify({ browser: "x", leaders: ["y"] })).toString("base64url")}.nonsense`)
    expect((await signInWithPin(request("POST", { email: "admin@example.com", pin: "2468" }))).status).toBe(429)
  })

  it("lets a hall of leaders ask from one address, and stops a script that goes through a list", async () => {
    const ip = "203.0.113.60"
    for (let i = 0; i < 40; i++) expect((await askFor(`guess${i}@example.com`, ip)).status, `email ${i + 1}`).toBe(200)
    expect((await askFor(PAOLO, ip)).status).toBe(429)
    // That didn't use up his own.
    for (let i = 0; i < 5; i++) expect((await askFor(PAOLO)).status).toBe(200)
  })

  it("counts wrong codes and wrong PINs from one address together", async () => {
    const ip = "203.0.113.61"
    for (let i = 0; i < 38; i++) await signInWithPin(request("POST", { email: `guess${i}@example.com`, pin: "0000" }, { ip }))
    const code = await codeFor(PAOLO)
    expect((await typeIn(wrong(code), ip)).status).toBe(401)
    expect((await typeIn(wrong(code), ip)).status).toBe(401)
    expect(await typeIn(code, ip)).toMatchObject({ status: 429, body: { error: expect.stringMatching(/^Too many tries/) } })
    // From anywhere else it still works.
    expect((await typeIn(code)).status).toBe(200)
  })
})

describe("a leader who never chose a PIN", () => {
  const BEA = "bea.santiago@example.com"
  beforeEach(() => app.sql("update members set pin = '1234' where email = $1", [BEA]))

  it("comes in with a code, and everything opens", async () => {
    await typeIn(await codeFor(BEA))
    expect((await people()).status).toBe(200)
    expect(await openHannah()).toBe(200)
    expect((await reply(await me(request("GET")))).body).toMatchObject({ authenticated: true, role: "core", pinFresh: true })
    // The PIN way stays shut: 1234 is still not a PIN.
    expect(await reply(await confirmPin(request("POST", { pin: "1234" })))).toMatchObject({ status: 409, body: { error: expect.stringContaining("haven't chosen a PIN") } })
    clearCookies()
    expect((await signInWithPin(request("POST", { email: BEA, pin: "1234" }))).status).toBe(401)
  })

  it("chooses one, stays signed in here, and signs in again elsewhere", async () => {
    await typeIn(await codeFor(BEA))
    const elsewhere = cookies().session!
    expect(await reply(await choosePin(request("POST", { newPin: "1234" })))).toMatchObject({ status: 400, body: { field: "newPin" } })
    expect((await choosePin(request("POST", { newPin: "739155" }))).status).toBe(200)
    expect((await people()).status).toBe(200)
    expect(await openHannah()).toBe(200)

    jar.set(SESSION_COOKIE, elsewhere)
    expect((await people()).status).toBe(403)
    clearCookies()
    expect((await signInWithPin(request("POST", { email: BEA, pin: "739155" }))).status).toBe(200)
  })
})

describe("a new PIN without the old one", () => {
  it("takes a code, not a PIN: whoever finds the phone open can't choose one", async () => {
    await signInWithPin(request("POST", { email: PAOLO, pin: "1357" }))
    expect(await reply(await choosePin(request("POST", { newPin: "739155" })))).toMatchObject({ status: 401, body: { code: "CODE_NEEDED" } })
  })

  it("can be chosen for fifteen minutes after the code, and only their own", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    const start = Date.now()
    const andrea = await idOf("admin@example.com")
    const pinOf = async (id: string) => (await app.sql<{ pin: string }>("select pin from members where id = $1", [id]))[0].pin
    const hers = await pinOf(andrea)
    await typeIn(await codeFor(PAOLO))

    vi.setSystemTime(start + 16 * MINUTE)
    expect((await choosePin(request("POST", { newPin: "739155" }))).status).toBe(401)
    vi.setSystemTime(start + 14 * MINUTE)
    expect((await choosePin(request("POST", { newPin: "739155", memberId: andrea }))).status).toBe(200)
    expect(await pinOf(andrea)).toBe(hers)
    vi.useRealTimers()

    clearCookies()
    await signInWithPin(request("POST", { email: "admin@example.com", pin: "2468" }))
    expect((await reply(await readLog())).body.entries[0]).toMatchObject({ by: "Paolo Marasigan", action: "new_pin", person: null })
    await app.sql("update members set pin = '1357' where email = $1", [PAOLO])
  })

  it("isn't waved through by the way that asks for the old one", async () => {
    await typeIn(await codeFor(PAOLO))
    const change = await changePin(request("POST", { memberId: await idOf(PAOLO), currentPin: "0000", newPin: "739155" }))
    expect(change.status).toBe(401)
  })
})

describe("\"Your PIN first\", with a code instead", () => {
  const staleSession = async () => {
    await signInWithPin(request("POST", { email: PAOLO, pin: "1357" }))
    const session = decodeSession(cookies().session)!
    jar.set(SESSION_COOKIE, encodeSession({ ...session, pinAt: session.pinAt! - 13 * 3600 }))
  }

  it("sends it to the leader's own email, whatever the phone says, and opens details", async () => {
    await staleSession()
    expect(await openHannah()).toBe(401)
    const code = await codeFrom(() => askMine(request("POST", { email: "someone.else@example.com" })))
    expect(app.letters().at(-1)!.to).toBe(PAOLO)

    expect((await typeMine(request("PUT", { code: wrong(code) }))).status).toBe(401)
    expect(await openHannah()).toBe(401)
    expect((await typeMine(request("PUT", { code }))).status).toBe(200)
    expect(await openHannah()).toBe(200)
    // And it lets them choose a new PIN, which is what forgetting it comes down to.
    expect((await choosePin(request("POST", { newPin: "739155" }))).status).toBe(200)
    await app.sql("update members set pin = '1357' where email = $1", [PAOLO])
  })

  it("doesn't take a code that was meant for another leader", async () => {
    await staleSession()
    const code = await codeFor("bea.santiago@example.com")
    expect(await reply(await typeMine(request("PUT", { code })))).toMatchObject({ status: 410, body: { code: "NEW_CODE" } })
    expect(await openHannah()).toBe(401)
  })
})
