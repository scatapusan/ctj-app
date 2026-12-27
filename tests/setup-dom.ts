/**
 * DOM matchers for component tests (toBeInTheDocument, toHaveFocus, …).
 *
 * vitest applies setupFiles to EVERY test file, including the route and
 * database suites that run in the node environment. Registering the matchers
 * there is harmless — they only touch the DOM when a test actually calls one,
 * and only jsdom files do, via their `// @vitest-environment jsdom` docblock.
 */
import "@testing-library/jest-dom/vitest"
import { configure } from "@testing-library/dom"

// A busy computer can take longer than the usual second to draw a whole page.
configure({ asyncUtilTimeout: 5000 })

// React only says this in the console. On a phone, the old one then stays on the page beside the new one.
const say = console.error.bind(console)
console.error = (...said: unknown[]) => {
  if (/two children with the same key|unique "key" prop/.test(String(said[0]))) throw new Error(said.map(String).join(" ").slice(0, 400))
  say(...said)
}

// jsdom has no screen, so it can't be asked about one. Every page asks whether it's the installed app.
if (typeof window !== "undefined") window.matchMedia ??= (query) => ({ matches: false, media: query }) as MediaQueryList
