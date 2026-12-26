/*
 * What the app can still do without signal.
 *
 * It keeps copies of pages to read, with the scripts and styles they need, and
 * shows one when the network doesn't answer. With signal every page comes from
 * the network, so a new version of the app is used at once.
 *
 * KEPT is the whole list of what may be kept. Whatever isn't on it, such as a
 * check-in, someone's own page, the console and everything under /api, goes
 * straight to the network, as if this file weren't there.
 */

/**
 * The switch. Make it false and put that live: each phone deletes everything
 * below and carries on without it, the next time it opens any page.
 */
const ON = true

/** Pages to read, the same for everybody. An address is on this list, or it's never kept. */
const CHAPTER = /^\/bible\/([a-z0-9-]+)\/\d+$/
const KEPT = [
  CHAPTER,
  /^\/(bible|study|install)$/,
  /^\/study\/[a-z0-9-]+(\/lead)?$/,
  /^\/study\/plans\/[a-z0-9-]+(\/\d+)?$/,
]
const onTheList = (path) => KEPT.some((kind) => kind.test(path))
/** What a search finds has the same address as the books, and is never kept. */
const mayKeep = ({ pathname, searchParams }) => onTheList(pathname) && !searchParams.has("q")

/** Shown in place of a page that isn't here. The second one finds chapters in the whole Bible, on phones that keep it. */
const NOT_HERE = "/offline"
const READER = "/bible/offline"

/** Another name here throws away what was kept under the old one. */
const PAGES = "ctj-pages-1"
const FILES = "ctj-files-1"
/** The whole Bible, a file for each book. components/public/offline/whole-bible.ts puts it there, when somebody asks for it. */
const BIBLE = "ctj-bible"

const MOST_PAGES = 80
const MOST_FILES = 160
const MINUTE = 60_000

self.addEventListener("install", (event) => {
  self.skipWaiting()
  // One after the other: they share most of their files.
  if (ON) event.waitUntil(keep(NOT_HERE).then(() => keep(READER)))
})

self.addEventListener("activate", (event) => event.waitUntil(takeOver()))

async function takeOver() {
  const ours = ON ? [PAGES, FILES, BIBLE] : []
  const old = (await caches.keys()).filter((name) => !ours.includes(name))
  await Promise.all(old.map((name) => caches.delete(name)))
  if (ON) await self.clients.claim()
  else await self.registration.unregister()
}

if (ON) {
  // Our own pages say which one was opened, and ask what would open.
  self.addEventListener("message", (event) => {
    const { keep: opened, has: wanted } = event.data
    if (opened) event.waitUntil(keepOpened(new URL(opened, self.location.origin)).catch(nothing))
    if (wanted) event.waitUntil(find(new URL(wanted, self.location.origin)).then((copy) => event.ports[0].postMessage(Boolean(copy))))
  })

  self.addEventListener("fetch", (event) => {
    const { request } = event
    const url = new URL(request.url)
    if (request.method !== "GET" || url.origin !== self.location.origin) return
    // Its name changes whenever what's in it does, so the one on the phone is always right.
    if (url.pathname.startsWith("/_next/static/")) event.respondWith(file(event, url.pathname))
    // A calendar file or a picture isn't a page, and Safari is particular about downloads.
    else if (request.mode === "navigate" && !/^\/(api|calendar|og|verse)\b/.test(url.pathname)) event.respondWith(page(request, url))
    // From one page to the next, Next only asks for what's new on it. Links it looks at ahead of time can wait.
    else if (request.headers.has("RSC") && !request.headers.has("Next-Router-Prefetch") && mayKeep(url)) event.respondWith(part(request, url))
  })
}

// A phone's own storage can be full or broken. Then everything still comes from
// the network, because people have to be able to check in.
const nothing = () => undefined

async function file(event, name) {
  const here = await caches.match(name, { cacheName: FILES }).catch(nothing)
  if (here) return here
  const answer = await fetch(event.request)
  if (answer.ok) {
    const copy = answer.clone()
    event.waitUntil(caches.open(FILES).then((files) => files.put(name, copy)).catch(nothing))
  }
  return answer
}

async function page(request, url) {
  const answer = ask(request)
  const copy = await find(url).catch(nothing)
  try {
    const reply = await within(answer, copy)
    return copy && reply.status >= 500 ? copy : reply
  } catch {
    return copy || caches.match(CHAPTER.test(url.pathname) ? READER : NOT_HERE)
  }
}

async function part(request, url) {
  const answer = ask(request)
  if (!(await find(url).catch(nothing))) return answer
  // After an error Next asks for the whole page instead, and that's what we have.
  return within(answer, true).catch(() => Response.error())
}

/** The Wi-Fi can be up with no internet behind it. Whoever reads on then shouldn't wait for every single page. */
let quiet = false

function ask(request) {
  const answer = fetch(request)
  answer.then(
    () => (quiet = false),
    () => (quiet = true),
  )
  return answer
}

/** With a copy at hand the network gets four seconds. Without one it gets twenty, where a browser can go on for minutes. */
function within(answer, copy) {
  let timer
  const tooLong = new Promise((_, reject) => {
    const giveUp = () => {
      quiet = true
      reject(new Error("No answer"))
    }
    timer = setTimeout(giveUp, !copy ? 20_000 : quiet ? 400 : 4_000)
  })
  return Promise.race([answer, tooLong]).finally(() => clearTimeout(timer))
}

/** What this phone can show for an address. */
async function find(url) {
  if (!mayKeep(url)) return
  const copy = await caches.match(url.pathname, { cacheName: PAGES })
  return copy || ((await hasBook(url)) ? caches.match(READER) : undefined)
}

async function hasBook({ pathname }) {
  const [, book] = CHAPTER.exec(pathname) || []
  if (!book || !(await caches.has(BIBLE))) return false
  const books = await (await caches.open(BIBLE)).keys()
  return books.some(({ url }) => url.endsWith(`/${book}`))
}

async function keepOpened(url) {
  if (mayKeep(url) && !(await hasBook(url))) await keep(url.pathname, 10 * MINUTE)
  await keep(NOT_HERE, 24 * 60 * MINUTE)
  await keep(READER, 24 * 60 * MINUTE)
}

/**
 * Keeps a page with everything it needs to open, unless the copy we have is
 * still fresh. It's asked for without cookies, so that nothing kept here can
 * ever have a person in it.
 */
async function keep(path, fresh = 0) {
  const pages = await caches.open(PAGES)
  const copy = await pages.match(path)
  // By how much it differs, because a phone's clock can be a year behind.
  if (copy && Math.abs(Date.now() - Date.parse(copy.headers.get("Date"))) < fresh) return
  // Safari won't open an answer that was redirected.
  const answer = await fetch(path, { credentials: "omit", redirect: "error" })
  // A lesson that was taken down goes from here too.
  if (answer.status === 404 && onTheList(path)) await pages.delete(path)
  const html = await answer.clone().text()
  if (!answer.ok || html.includes("data-not-loaded")) throw new Error(`${path} didn't load`)
  const files = await caches.open(FILES)
  await Promise.all(filesOf(html).map((name) => keepFile(files, name)))
  // Out first and then in again, so that the one opened longest ago is always at the front.
  await pages.delete(path)
  await pages.put(path, answer)
  await tidy(pages, files)
}

/**
 * The scripts, styles and fonts a page names. Next sends the end of a page in
 * pieces, cut anywhere, even through a name, so they're put together first. The
 * polyfills are for browsers too old to run any of this.
 */
function filesOf(html) {
  const whole = html.split('"])</script><script>self.__next_f.push([1,"').join("")
  const names = whole.match(/\bstatic\/(chunks|css|media)\/[\w%./-]+\.(js|css|woff2)\b/g)
  return [...new Set(names)].filter((name) => !name.includes("/polyfills-")).map((name) => `/_next/${name}`)
}

async function keepFile(files, name) {
  if (await files.match(name)) return
  const answer = await fetch(name)
  if (!answer.ok) throw new Error(`${name} didn't load`)
  await files.put(name, answer)
}

/** Lets go of the pages opened longest ago, and then of the files that no page needs anymore. */
async function tidy(pages, files) {
  const opened = (await pages.keys()).filter(({ url }) => onTheList(new URL(url).pathname))
  await Promise.all(opened.slice(0, -MOST_PAGES).map((page) => pages.delete(page)))
  const names = await files.keys()
  if (names.length <= MOST_FILES) return
  const needed = new Set((await Promise.all((await pages.matchAll()).map(async (page) => filesOf(await page.text())))).flat())
  await Promise.all(names.filter(({ url }) => !needed.has(new URL(url).pathname)).map((name) => files.delete(name)))
}
