/**
 * Which phone and which browser this is, because each hides "Add to Home
 * Screen" somewhere else. Browsers only say so in a roundabout way, and a guess
 * can be wrong, so the page always offers the others too.
 */
export type Phone =
  /** Up to iOS 18 the Share button is in the bar at the bottom. */
  | "iphone-safari"
  /** Since iOS 26 it can be behind the three dots. */
  | "iphone-safari-26"
  | "ipad"
  /** Chrome, Edge, Firefox and the rest. */
  | "iphone-other"
  /** The same ones before iOS 16.4, when only Safari could do it. */
  | "iphone-old"
  /** Messenger, Facebook and Instagram open links in a browser of their own, which can't do it at all. */
  | "iphone-inside"
  | "android-chrome"
  | "android-samsung"
  | "android-firefox"
  | "android-edge"
  | "android-other"
  | "android-inside"
  | "laptop"

const INSIDE_AN_APP = /FBAN|FBAV|FB_IAB|Instagram|MessengerForiOS|musical_ly|BytedanceWebview|\bLine\/|Viber/
const NOT_SAFARI = /CriOS|EdgiOS|FxiOS|OPT\/|OPiOS|GSA\/|DuckDuckGo|Ddg\/|YaBrowser|UCBrowser|Brave/

function onApple(agent: string, ipad: boolean): Phone {
  // A browser inside another app doesn't call itself Safari.
  if (INSIDE_AN_APP.test(agent) || !agent.includes("Safari/")) return "iphone-inside"
  if (NOT_SAFARI.test(agent)) {
    const [, major, minor] = /OS (\d+)_(\d+)/.exec(agent)?.map(Number) ?? []
    return major < 16 || (major === 16 && minor < 4) ? "iphone-old" : "iphone-other"
  }
  if (ipad) return "ipad"
  // Safari says its own version. The system's stays at 18 for good.
  return Number(/Version\/(\d+)/.exec(agent)?.[1]) >= 26 ? "iphone-safari-26" : "iphone-safari"
}

/** An iPad calls itself a Mac, but a Mac has no touch screen. */
export function whichPhone(agent: string, touchPoints = 0): Phone {
  const ipad = agent.includes("iPad") || (agent.includes("Macintosh") && touchPoints > 1)
  if (ipad || /iPhone|iPod/.test(agent)) return onApple(agent, ipad)
  if (!agent.includes("Android")) return "laptop"
  if (INSIDE_AN_APP.test(agent) || agent.includes("; wv)")) return "android-inside"
  if (agent.includes("SamsungBrowser/")) return "android-samsung"
  if (agent.includes("EdgA/")) return "android-edge"
  if (agent.includes("Firefox/")) return "android-firefox"
  // Everybody says Chrome. The phone makers' own browsers say something more.
  return /Chrome\//.test(agent) && !/(Browser|OPR|OPT|DuckDuckGo|Ddg)\//i.test(agent) ? "android-chrome" : "android-other"
}

export const isApple = (phone: Phone) => phone === "ipad" || phone.startsWith("iphone")

/** The app on the home screen of an iPhone or iPad, where there are no downloads and no Back button. Only those say this. */
export const isIPhoneApp = () => (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Opened from its own icon, without a browser around it. */
export const isInstalled = () => isIPhoneApp() || window.matchMedia("(display-mode: standalone)").matches
