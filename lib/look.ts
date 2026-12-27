/**
 * How the app looks on this phone: one of two looks, by day or at night. Everybody
 * chooses for themselves, and nobody has to: without a choice it's Barkada, by
 * day. The colors and measures are in lib/look-tokens.ts, and the page has them
 * by its `data-look` and `data-mode`.
 */
export const LOOKS = [
  { look: "youth", name: "Youth" },
  { look: "young-adult", name: "Young adult" },
] as const
export type Look = (typeof LOOKS)[number]["look"]

export const MODES = [
  { mode: "light", name: "Light" },
  { mode: "dark", name: "Dark" },
  /** What the phone itself is set to, also when that changes in the evening. */
  { mode: "phone", name: "Like my phone" },
] as const
export type Mode = (typeof MODES)[number]["mode"]

export interface Chosen {
  look: Look
  mode: Mode
}
const UNLESS_CHOSEN: Chosen = { look: "youth", mode: "light" }

export const isChoice = (value: unknown): value is Chosen => {
  const { look, mode } = (value ?? {}) as Partial<Chosen>
  return LOOKS.some((one) => one.look === look) && MODES.some((one) => one.mode === mode)
}

/**
 * In a cookie, because Safari empties a site's localStorage after a week without
 * a visit, and one that a page sets itself, too. The server sets this one again
 * (app/api/look). The page can read it, and it says nothing about anybody.
 */
export const LOOK_COOKIE = "ctj_look"
export const inCookie = ({ look, mode }: Chosen) => `${look}.${mode}`
const A_WEEK = 7 * 24 * 60 * 60

/** What a browser puts above the page, by look and mode. The same as the page's own color. */
const BARS = { "youth light": "#FFFDF6", "youth dark": "#111A2C", "young-adult light": "#F8FAFC", "young-adult dark": "#10141E" }

/**
 * Runs before anything is drawn, or the page would turn from one into the other
 * in front of somebody's eyes. Most pages are made once for everybody, so the
 * server can't do it. `?look=young-adult` is for a link in the young adults' chat.
 *
 * The bar's color is put in from here, too. If Next did that, it would come
 * again with every page somebody goes to, in the color for whoever hasn't chosen.
 */
export const putOnTheLook = `(function(){try{
var kept=/(?:^|; )${LOOK_COOKIE}=(youth|young-adult)\\.(light|dark|phone)(?=;|$)/.exec(document.cookie)||[0,"youth","light"],asked=/[?&]look=(youth|young-adult)(?=&|#|$)/.exec(location.search)
var look=asked?asked[1]:kept[1],mode=kept[2],page=document.documentElement.dataset
if(asked)document.cookie="${LOOK_COOKIE}="+look+"."+mode+";path=/;max-age=${A_WEEK};samesite=lax"
if(look!=="youth")page.look=look
if(mode==="dark"||mode==="phone"&&matchMedia("(prefers-color-scheme: dark)").matches)page.mode="dark"
var bar=document.createElement("meta");bar.name="theme-color";bar.content=${JSON.stringify(BARS)}[look+" "+(page.mode||"light")];document.head.appendChild(bar)
}catch(e){}})()`

function chosen(): Chosen | null {
  const [look, mode] = document.cookie.match(new RegExp(`(?:^|; )${LOOK_COOKIE}=([^;]*)`))?.[1].split(".") ?? []
  const kept = { look, mode }
  return isChoice(kept) ? kept : null
}

// The same object until something changes, for useSyncExternalStore.
let now: Chosen | undefined
export const currentChoice = (): Chosen => (now ??= chosen() ?? UNLESS_CHOSEN)
export const choiceOnTheServer = (): Chosen => UNLESS_CHOSEN

const heard = new Set<() => void>()
export function onChoice(tell: () => void): () => void {
  heard.add(tell)
  return () => void heard.delete(tell)
}

const phoneIsDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches

/** Puts it on the page. */
export function wear({ look, mode }: Chosen = currentChoice()): void {
  const page = document.documentElement
  const dark = mode === "dark" || (mode === "phone" && phoneIsDark())
  if (look === "youth") delete page.dataset.look
  else page.dataset.look = look
  if (dark) page.dataset.mode = "dark"
  else delete page.dataset.mode
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BARS[`${look} ${dark ? "dark" : "light"}`])
}

export function choose(change: Partial<Chosen>): void {
  const next = { ...currentChoice(), ...change }
  now = next
  document.cookie = `${LOOK_COOKIE}=${inCookie(next)};path=/;max-age=${A_WEEK};samesite=lax`
  keep(next)
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (still || !document.startViewTransition) wear(next)
  else document.startViewTransition(() => wear(next))
  heard.forEach((tell) => tell())
}

/** For longer than a week. When it doesn't get through, the next visit tries again. */
export const keep = (choice: Chosen) =>
  void fetch("/api/look", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(choice), keepalive: true }).catch(() => {})

/** A page that was open already, in another tab or in the browser's own memory, has what was chosen since then. Where cookies are blocked, it stays as it is. */
function lookAgain() {
  if (document.visibilityState === "hidden") return
  const { look, mode } = currentChoice()
  const kept = chosen()
  if (kept && (kept.look !== look || kept.mode !== mode)) {
    now = kept
    heard.forEach((tell) => tell())
  }
  wear()
}

/** Whoever has it like their phone's sees it change when the phone does. And what they chose somewhere else, they see here as well. */
export function keepLooking(): () => void {
  const phone = window.matchMedia("(prefers-color-scheme: dark)")
  const changed = () => currentChoice().mode === "phone" && wear()
  phone.addEventListener?.("change", changed)
  const again = ["pageshow", "focus"]
  again.forEach((type) => window.addEventListener(type, lookAgain))
  document.addEventListener("visibilitychange", lookAgain)
  return () => {
    phone.removeEventListener?.("change", changed)
    again.forEach((type) => window.removeEventListener(type, lookAgain))
    document.removeEventListener("visibilitychange", lookAgain)
  }
}
