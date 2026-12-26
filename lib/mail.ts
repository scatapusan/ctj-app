import nodemailer, { type Transporter } from "nodemailer"

/**
 * Sending email. Server only, and only for signing in: a leader's code, and the
 * test in Admin tools. The app never writes to a member.
 *
 * It goes out through the church's own Gmail with an app password
 * (GMAIL_ADDRESS, GMAIL_APP_PASSWORD), which needs no domain and lands in
 * inboxes. MAIL_URL (smtps://user:password@host) and MAIL_FROM are for any other
 * mail server, and for the demo. With neither, codes are off and nothing in the
 * app mentions them.
 */

/** A leader is standing at the door, waiting for this. */
const GIVE_UP_MS = 8_000
const PATIENCE = { connectionTimeout: 5_000, greetingTimeout: 5_000, socketTimeout: 6_000 }

/** Having worked this recently, it works. */
const TRUST_MS = 60_000
let workedAt = 0

/** What went wrong, for the words in Admin tools (components/admin/tools/email-codes.tsx). */
export type MailTrouble =
  /** The mail server doesn't take the password we have. */
  | "password"
  /** No answer. */
  | "silent"
  /** Too many emails today, or too many sign-ins. */
  | "limit"
  | "other"

export class MailFailure extends Error {
  constructor(readonly trouble: MailTrouble) {
    super(`email: ${trouble}`)
    this.name = "MailFailure"
  }
}

function settings() {
  const { MAIL_URL, MAIL_FROM, GMAIL_ADDRESS, GMAIL_APP_PASSWORD } = process.env
  if (MAIL_URL && MAIL_FROM) return { from: MAIL_FROM.trim(), server: { url: MAIL_URL.trim() } }
  if (!GMAIL_ADDRESS || !GMAIL_APP_PASSWORD) return null
  const from = GMAIL_ADDRESS.trim()
  // Google shows it in four groups of four, and that's how it gets pasted.
  const pass = GMAIL_APP_PASSWORD.replace(/\s/g, "")
  return { from, server: { host: "smtp.gmail.com", port: 465, secure: true, auth: { user: from, pass } } }
}

/** Whether somebody has set this up. It says nothing about whether it works. */
export const canSendMail = () => settings() !== null

export interface MailStatus {
  on: boolean
  /** The address that codes come from, for an admin to recognize. */
  from: string | null
  /** One of the two settings is there. This is the other one. */
  missing: string | null
}

export function mailStatus(): MailStatus {
  const from = settings()?.from ?? null
  const pair = [
    ["GMAIL_ADDRESS", "GMAIL_APP_PASSWORD"],
    ["MAIL_URL", "MAIL_FROM"],
  ].find((names) => names.some((name) => process.env[name]))
  return { on: from !== null, from, missing: from ? null : (pair?.find((name) => !process.env[name]) ?? null) }
}

/**
 * Sign in to the mail server and leave again. Throws a MailFailure when nothing
 * could be sent now. Once a minute is enough: Google only allows so many
 * sign-ins, and a script that keeps asking for codes mustn't use them up.
 *
 * This happens for every email that asks for a code, a leader's or not. Sending
 * is only for leaders, so what a send found out must never count here: the next
 * stranger would have to wait a little less, or more, and know.
 */
export async function checkMail(): Promise<void> {
  if (Date.now() - workedAt <= TRUST_MS) return
  workedAt = 0
  await withServer((server) => server.verify())
  workedAt = Date.now()
}

/** Throws a MailFailure when it can't be sent. */
export async function sendMail({ to, ...message }: { to: string; subject: string; text: string; html: string }): Promise<void> {
  await withServer((server) =>
    server.sendMail({
      ...message,
      from: { name: "CTJ Marikina", address: settings()!.from },
      // Never as text, where a comma could turn one address into two.
      to: { name: "", address: to },
      // So that nobody's "I'm on vacation" answers it.
      headers: { "Auto-Submitted": "auto-generated" },
    }),
  )
}

async function withServer(work: (server: Transporter) => Promise<unknown>): Promise<void> {
  const server = nodemailer.createTransport({ ...settings()!.server, ...PATIENCE })
  let timer: NodeJS.Timeout
  const tooLong = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("no answer in time"), { code: "ETIMEDOUT" })), GIVE_UP_MS)
  })
  try {
    await Promise.race([work(server), tooLong])
  } catch (error) {
    const trouble = troubleWith(error as SmtpError)
    // Mail servers like to repeat the address they're refusing. It stays out of the log.
    console.error(`email failed (${trouble}):`, (error as Error).message.replace(/\S+@\S+/g, "(address)"))
    throw new MailFailure(trouble)
  } finally {
    clearTimeout(timer!)
  }
}

interface SmtpError {
  code?: string
  responseCode?: number
  response?: string
}

export function troubleWith({ code, responseCode, response = "" }: SmtpError): MailTrouble {
  // Google counts sign-ins as well, and says that where it would say "wrong password".
  if (/limit|too many|try again later/i.test(response)) return "limit"
  if (code === "EAUTH" || responseCode === 530) return "password"
  if (code === "ETIMEDOUT" || code === "ECONNECTION" || code === "ESOCKET" || code === "EDNS") return "silent"
  return "other"
}
