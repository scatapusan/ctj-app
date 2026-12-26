/**
 * The demo's mailbox: a mail server on this computer that keeps whatever it is
 * given. The app's own code really sends, to people who don't exist, and
 * nothing leaves this computer.
 *
 * Like Google, it wants the right password. That way "the app password stopped
 * working" can be tried too.
 */
import net from "node:net"

const USER = "demo"
const PASSWORD = "demo"

/** @param {number} [port] 0 for any free one */
export async function startMailbox(port = 0) {
  /** Oldest first. */
  const letters = []

  const server = net.createServer((socket) => {
    const say = (line) => socket.write(`${line}\r\n`)
    let waiting = ""
    let inLetter = false
    let allowed = false

    function answer(line) {
      const command = line.toUpperCase()
      if (command.startsWith("EHLO")) return say("250-demo\r\n250 AUTH PLAIN")
      if (command.startsWith("AUTH PLAIN ")) {
        allowed = Buffer.from(line.slice(11), "base64").toString() === `\0${USER}\0${PASSWORD}`
        return say(allowed ? "235 2.7.0 Accepted" : "535 5.7.8 Username and Password not accepted")
      }
      if (command === "QUIT") return socket.end("221 Bye\r\n")
      if (!allowed) return say("530 5.7.0 Authentication Required")
      inLetter = command === "DATA"
      say(inLetter ? "354 Go ahead" : "250 OK")
    }

    socket.setEncoding("utf8")
    socket.on("error", () => {})
    socket.on("data", (chunk) => {
      waiting += chunk
      for (;;) {
        const end = inLetter ? "\r\n.\r\n" : "\r\n"
        const at = waiting.indexOf(end)
        if (at === -1) return
        const part = waiting.slice(0, at)
        waiting = waiting.slice(at + end.length)
        if (!inLetter) answer(part)
        else {
          letters.push(read(part))
          inLetter = false
          say("250 Kept")
        }
      }
    })
    say("220 demo")
  })
  await new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, "127.0.0.1", resolve)
  })

  return {
    letters,
    url: `smtp://${USER}:${PASSWORD}@127.0.0.1:${server.address().port}`,
    show: (req, res) => {
      const asList = String(req.headers.accept ?? "").includes("application/json")
      res.writeHead(200, { "content-type": asList ? "application/json; charset=utf-8" : "text/html; charset=utf-8" })
      res.end(asList ? JSON.stringify(letters) : page(letters))
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

/** The headers by name, and what comes after them. */
function split(raw) {
  const at = raw.indexOf("\r\n\r\n")
  const lines = raw.slice(0, at).replace(/\r\n[ \t]+/g, " ").split("\r\n")
  const headers = Object.fromEntries(lines.map((line) => line.split(/:\s*(.*)/s)).map(([name, value]) => [name.toLowerCase(), value]))
  return { headers, body: raw.slice(at + 4) }
}

function decode({ headers, body }) {
  if (headers["content-transfer-encoding"] !== "quoted-printable") return body
  const bytes = body.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  return Buffer.from(bytes, "latin1").toString("utf8")
}

/** As much of an email as the app writes: the same words twice, as plain text and as a page. */
function read(raw) {
  // On the way here, a line that starts with a period was given a second one.
  const { headers, body } = split(raw.replace(/^\.\./gm, "."))
  const boundary = headers["content-type"].match(/boundary="(.+?)"/)[1]
  const parts = body.split(`--${boundary}`).slice(1, -1).map((part) => split(part.slice(2, -2)))
  const [text, html] = parts.map(decode)
  return { from: headers.from, to: headers.to, subject: headers.subject, text, html, at: new Date().toISOString() }
}

const safe = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")

function page(letters) {
  const list = [...letters].reverse().map(
    ({ to, subject, html, at }) => `
      <h2>${safe(subject)}</h2>
      <p>To ${safe(to)}, ${new Date(at).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila" })}</p>
      <iframe srcdoc="${safe(html)}" title="The email" sandbox></iframe>`,
  )
  return `<!doctype html>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="refresh" content="5">
    <title>The demo's mailbox</title>
    <style>
      body { font: 16px/1.5 system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem }
      h2 { margin: 2rem 0 0 } p { margin: 0 0 .5rem } iframe { width: 100%; height: 20rem; border: 2px solid #ccc; border-radius: 8px }
    </style>
    <h1>The demo's mailbox</h1>
    <p>Every email the demo sends ends up here, the newest on top. None of them leaves this computer.</p>
    ${list.join("") || "<p>Nothing yet.</p>"}`
}
