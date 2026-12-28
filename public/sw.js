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

/** Pages to read, the same for everybody. An address is on this list, or it's never kept. Of the Bibles, only those that are free for everyone. */
const CHAPTER = /^\/bible\/([a-z0-9-]+)\/\d+(?:\/(kjv|asnd))?$/
/** Also in a publisher's Bible. That's never kept, but the same chapter may be here in one of ours. */
const IN_ANY_BIBLE = /^\/bible\/([a-z0-9-]+)\/\d+(?:\/([a-z]+))?$/
const KEPT = [
  CHAPTER,
  /^\/(bible|study|guide|install)$/,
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
    const { keep: opened, has: wanted, exactly } = event.data
    // It may have come from this phone, and then it doesn't know that the network is quiet.
    if (opened && event.source) event.source.postMessage({ answered: !quiet })
    if (opened) event.waitUntil(keepOpened(new URL(opened, self.location.origin)).catch(nothing))
    // The page for no signal is always here. Whoever asks for that one wants to know whether this file is at work.
    const look = exactly ? find : findAny
    const looked = wanted && (wanted === NOT_HERE ? caches.match(NOT_HERE) : look(new URL(wanted, self.location.origin)))
    if (wanted) event.waitUntil(looked.then((copy) => event.ports[0].postMessage(Boolean(copy))))
  })

  self.addEventListener("fetch", (event) => {
    const { request } = event
    const url = new URL(request.url)
    // The search box, sent before the page was awake. The books are here, and what they typed can't be looked up.
    if (request.mode === "navigate" && url.pathname === "/bible/find") return event.respondWith(fetch(request).catch(() => Response.redirect(new URL("/bible", self.location.origin), 303)))
    if (request.method !== "GET" || url.origin !== self.location.origin) return
    // Its name changes whenever what's in it does, so the one on the phone is always right.
    if (url.pathname.startsWith("/_next/static/")) event.respondWith(file(event, url.pathname))
    // A calendar file or a picture isn't a page, and Safari is particular about downloads.
    else if (request.mode === "navigate" && !/^\/(api|calendar|og|verse)\b/.test(url.pathname)) event.respondWith(page(request, url))
    // From one page to the next, Next only asks for what's new on it. It does that ahead of
    // time too, and a tap then waits for the answer to that. So those can't go on forever either.
    else if (request.headers.has("RSC") && mayKeep(url)) event.respondWith(part(request, url))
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
  // Better than nothing, but no reason to stop waiting for the one they asked for while that's only slow.
  const other = copy ? undefined : await inAnother(url).catch(nothing)
  try {
    const reply = await within(answer, copy ? 400 : quiet && other ? 1_500 : undefined)
    return reply.status < 500 ? reply : copy || other || (await notWorking().catch(nothing)) || reply
  } catch {
    return copy || other || caches.match(IN_ANY_BIBLE.test(url.pathname) ? READER : NOT_HERE)
  }
}

/** Our server is down, and what it says about that is nothing anyone can use. The page for no signal knows better, and has other words for this. */
async function notWorking() {
  const html = await (await caches.match(NOT_HERE)).text()
  return new Response(html.replace("<html", "<html data-server-down"), { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })
}

async function part(request, url) {
  const answer = ask(request)
  if (!(await find(url).catch(nothing))) return answer
  // After an error Next asks for the whole page instead, and that's what we have.
  return within(answer, 400).catch(() => Response.error())
}

/** The Wi-Fi can be up with no internet behind it. Whoever reads on then shouldn't wait for every single page. */
let quiet = false

/** The pages that are open hear it too. A tap on what isn't here can then say so at once, instead of doing nothing. */
function hear(answered) {
  if (quiet === !answered) return
  quiet = !answered
  const tell = (pages) => pages.forEach((page) => page.postMessage({ answered }))
  void self.clients.matchAll({ type: "window" }).then(tell).catch(nothing)
}

function ask(request) {
  const answer = fetch(request)
  answer.then(
    () => hear(true),
    () => hear(false),
  )
  return answer
}

/** An answer came after all, when we'd given up on it. So there's signal, and the next page gets all the time it needs. */
let slow = false

/**
 * With a copy at hand the network gets four seconds, and only `afterSilence`
 * when it has just been quiet: hardly any, or a little more when the copy is in
 * another Bible. Without one it gets a minute, but only if it's really just
 * slow: after six seconds, something has to come back soon. That's something
 * tiny, or the page itself, when everything takes as long.
 */
async function within(answer, afterSilence) {
  const late = (ms) => new Promise((resolve) => setTimeout(resolve, ms, "late"))
  const first = await Promise.race([answer, late(afterSilence ? (quiet ? afterSilence : 4_000) : 6_000)])
  if (first !== "late") {
    slow = false
    return first
  }
  if (!afterSilence && (slow || !quiet)) {
    const tiny = () =>
      fetch("/icon-192.png", { method: "HEAD", cache: "no-store" }).then(
        () => "tiny",
        () => "late",
      )
    let next = slow ? "tiny" : await Promise.race([answer, tiny(), late(4_000)])
    if (next === "tiny") next = await Promise.race([answer, late(54_000)])
    if (next !== "late") return next
  }
  answer.then(() => (slow = true), nothing)
  hear(false)
  throw new Error("No answer")
}

const findAny = async (url) => (await find(url)) || inAnother(url)

/** What this phone can show for an address. */
async function find(url) {
  if (!mayKeep(url)) return
  const copy = await caches.match(url.pathname, { cacheName: PAGES })
  return copy || ((await hasBook(url)) ? caches.match(READER) : undefined)
}

/** The same chapter in another of our Bibles: from the whole of it, or because they've read it there. The reader finds it, and says which one it is. */
async function inAnother(url) {
  if (!IN_ANY_BIBLE.test(url.pathname)) return
  const chapter = url.pathname.replace(/\/[a-z]+$/, "")
  const pages = (await (await caches.open(PAGES)).keys()).map((page) => new URL(page.url).pathname)
  const wasRead = pages.some((path) => path === chapter || path.startsWith(`${chapter}/`))
  return wasRead || (await hasBook(url, "in any")) ? caches.match(READER) : undefined
}

/** In the Bible that the address is about, unless any will do. */
async function hasBook({ pathname }, inAny) {
  const [, book, version = "bsb"] = IN_ANY_BIBLE.exec(pathname) || []
  if (!book || !(await caches.has(BIBLE))) return false
  const books = await (await caches.open(BIBLE)).keys()
  return books.some(({ url }) => url.endsWith(`/${book}`) && (inAny || url.includes(`/${version}-`)))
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
