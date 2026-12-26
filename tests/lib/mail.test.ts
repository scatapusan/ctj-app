import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { startMailbox } from "@/scripts/demo/mail.mjs"
import { canSendMail, checkMail, mailStatus, sendMail, troubleWith } from "@/lib/mail"

const NAMES = ["MAIL_URL", "MAIL_FROM", "GMAIL_ADDRESS", "GMAIL_APP_PASSWORD"]
const set = (values: Record<string, string>) => NAMES.forEach((name) => vi.stubEnv(name, values[name] ?? ""))

beforeEach(() => set({}))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe("whether email is set up", () => {
  it("takes both settings, and says which one is missing", () => {
    expect(mailStatus()).toEqual({ on: false, from: null, missing: null })
    set({ GMAIL_ADDRESS: "ctj@gmail.com" })
    expect([canSendMail(), mailStatus()]).toEqual([false, { on: false, from: null, missing: "GMAIL_APP_PASSWORD" }])
    set({ GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" })
    expect(mailStatus().missing).toBe("GMAIL_ADDRESS")
    set({ GMAIL_ADDRESS: " ctj@gmail.com ", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" })
    expect([canSendMail(), mailStatus()]).toEqual([true, { on: true, from: "ctj@gmail.com", missing: null }])
    set({ MAIL_URL: "smtps://user:password@mail.example.com" })
    expect(mailStatus().missing).toBe("MAIL_FROM")
  })
})

describe("asking the mail server whether it works", () => {
  it("is done once a minute at most, so that a script can't use up the sign-ins Google allows", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.useFakeTimers({ toFake: ["Date"] })
    const mailbox = await startMailbox()
    set({ MAIL_URL: mailbox.url, MAIL_FROM: "ctj@example.com" })
    await checkMail()
    await mailbox.close()
    await checkMail()
    vi.setSystemTime(Date.now() + 61_000)
    await expect(checkMail()).rejects.toMatchObject({ trouble: "silent" })
    // Once it has failed, everyone who asks finds out for themselves.
    await expect(checkMail()).rejects.toMatchObject({ trouble: "silent" })
    vi.useRealTimers()
  })

  it("never goes by how a send went, or the next stranger's wait would say that somebody was a leader", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.useFakeTimers({ toFake: ["Date"] })
    const mailbox = await startMailbox()
    set({ MAIL_URL: mailbox.url, MAIL_FROM: "ctj@example.com" })
    const code = { to: "paolo@example.com", subject: "Hi", text: "Hi", html: "Hi" }
    await checkMail()
    const start = Date.now()
    vi.setSystemTime(start + 45_000)
    await sendMail(code)
    await mailbox.close()
    // One that fails doesn't make the next one wait, either.
    await expect(sendMail(code)).rejects.toMatchObject({ trouble: "silent" })
    await checkMail()
    vi.setSystemTime(start + 61_000)
    await expect(checkMail()).rejects.toMatchObject({ trouble: "silent" })
    vi.useRealTimers()
  })
})

describe("what went wrong", () => {
  it.each([
    ["an app password that was thrown away", { code: "EAUTH", responseCode: 535, response: "535-5.7.8 Username and Password not accepted" }, "password"],
    ["the Gmail's own password instead of an app password", { code: "EAUTH", responseCode: 534, response: "534-5.7.9 Application-specific password required" }, "password"],
    ["too many sign-ins", { code: "EAUTH", responseCode: 454, response: "454 4.7.0 Too many login attempts, please try again later" }, "limit"],
    ["five hundred emails in a day", { code: "EMESSAGE", responseCode: 550, response: "550-5.4.5 Daily user sending limit exceeded" }, "limit"],
    ["no way there", { code: "EDNS" }, "silent"],
    ["no answer", { code: "ETIMEDOUT" }, "silent"],
    ["anything else", { code: "EENVELOPE", responseCode: 553, response: "553 5.1.3 The recipient address is not valid" }, "other"],
  ])("%s", (_, error, trouble) => {
    expect(troubleWith(error)).toBe(trouble)
  })

  it("is in the log, without anybody's address", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const mailbox = await startMailbox()
    set({ MAIL_URL: mailbox.url.replace(":demo@", ":wrong@"), MAIL_FROM: "ctj@example.com" })
    await expect(checkMail()).rejects.toMatchObject({ trouble: "password" })
    await expect(sendMail({ to: "paolo@example.com", subject: "Hi", text: "Hi", html: "Hi" })).rejects.toMatchObject({ trouble: "password" })
    await mailbox.close()
    await expect(checkMail()).rejects.toMatchObject({ trouble: "silent" })
    expect(log).toHaveBeenCalledTimes(3)
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/paolo|ctj@|wrong/)
  })
})
