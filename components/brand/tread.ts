/**
 * Every event gets its own print: the tread of a shoe sole, the way Marikina's
 * shoemakers would press it. A traction field (herringbone, wave or bars) and
 * one pivot circle, worked out from the event's id, so the same event looks the
 * same on the home page, the pass, the poster and the link preview.
 *
 * Returns plain SVG text, under 1 KB, with no images to upload and nothing to
 * download on weak signal. Kept free of React so the poster and the share
 * image can use it too.
 */

const INK = "#1F2B4D"

/** Background and tread colours. Neighbouring events get different pairs. */
const PAIRS = [
  ["#FFC53D", INK],
  [INK, "#FFC53D"],
  ["#E7C08D", INK],
  ["#B9DDF0", INK],
  ["#C74A1F", INK],
] as const

const FIELDS = ["herringbone", "wave", "bars"] as const
const ANGLES = [0, 90, 45, -45] as const
/** Where the pivot circle sits, as fractions of width and height. */
const PIVOTS = [
  [0.84, 0.16],
  [0.14, 0.2],
  [0.86, 0.9],
  [0.5, 0],
] as const

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export interface TreadOptions {
  width: number
  height: number
  /** Pivot size against the shorter side. */
  pivot?: number
  /** Pattern scale; smaller for thumbnails. */
  tile?: number
  /** Pin the pivot to a corner, for layouts that put a plate over the other side. */
  pivotAt?: readonly [number, number]
}

export function treadColors(seed: string): { background: string; tread: string } {
  const [background, tread] = PAIRS[hash(seed) % PAIRS.length]
  return { background, tread }
}

export function treadSvg(seed: string, { width: w, height: h, pivot = 0.68, tile, pivotAt }: TreadOptions): string {
  const n = hash(seed)
  const { background: bg, tread: fg } = treadColors(seed)
  const field = FIELDS[(n >>> 8) % FIELDS.length]
  const angle = ANGLES[(n >>> 12) % ANGLES.length]
  const [px, py] = pivotAt ?? PIVOTS[(n >>> 16) % PIVOTS.length]
  const t = tile ?? [20, 24, 28][(n >>> 4) % 3]
  const cx = w * px
  const cy = h * py
  const r = Math.min(w, h) * pivot
  // Unique per size as well as per event: two prints of one event on a page
  // must not share a pattern definition.
  const id = `t${n.toString(36)}${Math.round(w)}x${Math.round(h)}`

  let tw = t
  let th = t * 0.62
  const s = t * 0.24
  let shapes: string
  if (field === "herringbone") {
    const zig = (y: number) => `M${-t * 0.5} ${y + th}L0 ${y}L${t * 0.5} ${y + th}L${t} ${y}L${t * 1.5} ${y + th}`
    shapes = `<path d="${zig(th * 0.5)}${zig(-th * 0.5)}" fill="none" stroke="${fg}" stroke-width="${s}"/>`
  } else if (field === "wave") {
    tw = t * 1.4
    const swell = th * 0.84
    shapes = [-1, 0, 1]
      .map(
        (k) =>
          `<path d="M${-tw / 2} ${th * (k + 0.5)}q${tw / 4} ${-swell} ${tw / 2} 0t${tw / 2} 0t${tw / 2} 0t${tw / 2} 0" fill="none" stroke="${fg}" stroke-width="${s}"/>`,
      )
      .join("")
  } else {
    tw = t * 1.5
    th = t
    const bar = t * 0.26
    const rect = (x: number, y: number) =>
      `<rect x="${tw * x}" y="${th * y}" width="${tw * 0.62}" height="${bar}" rx="${bar / 2}" fill="${fg}"/>`
    shapes = rect(0.06, 0.12) + rect(0.56, 0.62) + rect(-0.44, 0.62)
  }

  const rings = [5, 4, 3, 2, 1]
    .map((k) => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${((r * k) / 5).toFixed(1)}" fill="${k % 2 ? fg : bg}"/>`)
    .join("")

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">` +
    `<defs><pattern id="${id}" width="${tw}" height="${th}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">${shapes}</pattern></defs>` +
    `<rect width="${w}" height="${h}" fill="${bg}"/><rect width="${w}" height="${h}" fill="url(#${id})"/>` +
    `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 1.14).toFixed(1)}" fill="${bg}"/>${rings}</svg>`
  )
}
