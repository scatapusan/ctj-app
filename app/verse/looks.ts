import { LINE, setType, type Measure } from "@/app/verse/set-type"
import { treadColors, treadSvg } from "@/components/brand/tread"

/** The five looks a verse can have. Each says where the words go, and draws what's behind them. */

const INK = "#1F2B4D"
const PAPER = "#FFFDF6"
const CREAM = "#FFF3D1"
const SUN = "#FFC53D"
const CORAL = "#C74A1F"
const RIVER = "#B9DDF0"
const LEATHER = "#E7C08D"
const ON_INK = "#C3C9DD"

export const WIDTH = 1080

export interface Page {
  height: number
  /** A story is tall, and the phone's own buttons lie over its top and bottom. */
  story: boolean
  quote: string
  reference: string
  measure: Measure
}

export interface Layout {
  /** SVG for what's behind the words. */
  behind: string
  words: { left: number; top: number; size: number; lines: string[]; color: string; /** What's free on their left. */ margin: number }
  /** The reference and the church, on one line, or one above the other. */
  foot: { left: number; top: number; width: number; color: string; small: string; stacked?: boolean }
}

const rect = (x: number, y: number, width: number, height: number, color: string) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${color}"/>`

/** The verse's own print, in this look's color: the first of its prints that comes in it. */
function print(page: Page, color: string, box: { x: number; y: number; width: number; height: number }, pivotAt: [number, number], pivot?: number) {
  let n = 0
  while (treadColors(`${page.reference} ${n}`).background !== color) n++
  const { x, y, width, height } = box
  const svg = treadSvg(`${page.reference} ${n}`, { width, height, tile: 72, pivot, pivotAt, pieceByPiece: true })
  return `<svg x="${x}" y="${y}" width="${width}" height="${height}">${svg}</svg>`
}

/** Words above, below or beside something: a margin, and what has to be left for the rest. */
const margins = ({ story }: Page) => (story ? { side: 84, foot: 150, top: 270, bottom: 330, largest: 300 } : { side: 72, foot: 106, top: 72, bottom: 64, largest: 230 })

/** The words at the bottom, and whatever is above them as tall as they leave it. */
function standing(page: Page, least: number, color: string) {
  const { side, foot, bottom, largest } = margins(page)
  const width = WIDTH - side * 2
  const type = setType(page.quote, page.measure, { width, height: page.height - least - bottom - foot, largest })
  const top = Math.round(page.height - bottom - foot - type.lines.length * type.size * LINE)
  return {
    above: top,
    words: { left: side, top, color, margin: side, ...type },
    foot: { left: side, top: page.height - bottom - 64, width, color, small: color },
  }
}

function sunshine(page: Page): Layout {
  const gap = page.story ? 76 : 52
  const { above, ...rest } = standing(page, (page.story ? 420 : 180) + gap, INK)
  const height = above - gap
  return {
    ...rest,
    behind:
      rect(0, 0, WIDTH, page.height, SUN) +
      print(page, SUN, { x: 0, y: 0, width: WIDTH, height }, [0.84, 0.16]) +
      rect(0, height - 5, WIDTH, 10, INK) +
      (page.story ? print(page, SUN, { x: 0, y: page.height - 170, width: WIDTH, height: 170 }, [0.16, 1.1], 1.3) + rect(0, page.height - 175, WIDTH, 10, INK) : ""),
  }
}

function night(page: Page): Layout {
  const { side, top, foot, largest } = margins(page)
  const gap = page.story ? 90 : 52
  const width = WIDTH - side * 2
  const type = setType(page.quote, page.measure, { width, height: page.height - top - foot - gap - (page.story ? 420 : 170), largest })
  const below = Math.round(top + type.lines.length * type.size * LINE + foot)
  return {
    words: { left: side, top, color: SUN, margin: side, ...type },
    foot: { left: side, top: below - 64, width, color: PAPER, small: ON_INK },
    behind:
      rect(0, 0, WIDTH, page.height, INK) +
      print(page, INK, { x: 0, y: below + gap, width: WIDTH, height: page.height - below - gap }, [0.16, 0.9]),
  }
}

/** Like the pass someone gets at the door. */
function ticket(page: Page): Layout {
  const [side, pad, foot, room] = page.story ? [64, 66, 150, 1370] : [56, 54, 124, page.height - 126]
  const width = WIDTH - side * 2 - 14
  const inner = width - pad * 2
  const type = setType(page.quote, page.measure, { width: inner, height: room - pad * 1.8 - foot, largest: page.story ? 250 : 210 })
  const words = Math.round(type.lines.length * type.size * LINE + pad * 1.8)
  const top = Math.round((page.height - words - foot - 14) / 2) - (page.story ? 30 : 0)
  const box = `x="${side}" y="${top}" width="${width}" height="${words + foot}" rx="52"`
  return {
    words: { left: side + pad, top: top + pad, color: INK, margin: pad, ...type },
    foot: { left: side + pad, top: top + words + (foot - 64) / 2, width: inner, color: INK, small: INK },
    behind:
      print(page, CORAL, { x: 0, y: 0, width: WIDTH, height: page.height }, [0.88, 0.07], 0.6) +
      `<rect ${box} fill="${INK}" stroke="${INK}" stroke-width="8" transform="translate(14 14)"/>` +
      `<rect ${box} fill="${CREAM}"/>` +
      `<path d="M${side} ${top + words}v${52 - words}a52 52 0 0 1 52 -52h${width - 104}a52 52 0 0 1 52 52v${words - 52}z" fill="${PAPER}"/>` +
      `<path d="M${side} ${top + words}h${width}" stroke="${INK}" stroke-width="6" stroke-dasharray="20 14"/>` +
      `<rect ${box} fill="none" stroke="${INK}" stroke-width="8"/>`,
  }
}

function river(page: Page): Layout {
  const { above, ...rest } = standing(page, page.story ? 540 : 230, INK)
  const radius = Math.min(above - 56, page.story ? 900 : 620)
  const rings = [5, 4, 3, 2, 1].map((k) => `<circle cx="${WIDTH * 0.8}" cy="0" r="${(radius * k) / 5}" fill="${k % 2 ? INK : RIVER}"/>`)
  return { ...rest, behind: rect(0, 0, WIDTH, page.height, RIVER) + rings.join("") }
}

/** The print down one side, like the spine of a book. */
function spine(page: Page): Layout {
  const { top, bottom } = margins(page)
  const [band, gap, side, foot] = page.story ? [236, 84, 60, 190] : [176, 72, 56, 150]
  const left = band + gap
  const width = WIDTH - left - side
  const type = setType(page.quote, page.measure, { width, height: page.height - top - bottom - foot, largest: page.story ? 240 : 200 })
  return {
    words: { left, top, color: INK, margin: gap, ...type },
    foot: { left, top: page.height - bottom - 104, width, color: CORAL, small: INK, stacked: true },
    behind:
      rect(0, 0, WIDTH, page.height, PAPER) +
      print(page, LEATHER, { x: 0, y: 0, width: band, height: page.height }, [1, 0.86], 1.1) +
      rect(band - 5, 0, 10, page.height, INK),
  }
}

export const LOOKS: ((page: Page) => Layout)[] = [sunshine, night, ticket, river, spine]
