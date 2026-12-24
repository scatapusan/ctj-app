import { qrPath } from "@/lib/qr"
import { treadSvg } from "@/components/brand/tread"
import { filipinoWeekday, parseDay } from "@/lib/manila"

/**
 * Where everything goes on an A4 poster, in millimetres.
 *
 * The page draws it as SVG and the saved picture draws it on a canvas, both from
 * this one description, so the two can't drift apart. It is worked out from the
 * bottom up: the QR code keeps its size whatever the event is called, and the
 * print across the top takes the room that's left.
 */
export const PAGE = { width: 210, height: 297 }
const EDGE = 12
const COLUMN = PAGE.width - EDGE * 2

export interface PosterContent {
  /** What the print is made from: the event's id. */
  seed: string
  /** The address in the QR code. */
  url: string
  title: string
  details: string
  instruction: string
  /** On the plate. Without a day it's the church's own poster, and says CTJ. */
  day: string | null
}

export interface PosterText {
  text: string
  x: number
  /** The baseline. */
  y: number
  size: number
  weight: 700 | 800 | 900
}
interface Box {
  x: number
  y: number
  width: number
  height: number
}
export interface PosterLayout {
  print: { svg: string; height: number }
  plate: Box
  /** The frame around the QR code, quiet zone included. */
  frame: Box
  /** Dark squares as one path, `cell` mm each, starting at (x, y). */
  qr: { path: string; x: number; y: number; cell: number }
  texts: PosterText[]
}

/** How wide a text is, in the same unit as its size. */
export type Measure = (text: string, size: number, weight: number) => number

function wrap(text: string, fits: (line: string) => boolean): string[] {
  const lines: string[] = []
  let line = ""
  for (const word of text.split(" ")) {
    const longer = line ? `${line} ${word}` : word
    if (fits(longer)) {
      line = longer
      continue
    }
    if (line) lines.push(line)
    line = word
    // One word wider than the page: a pasted link, or a name with no spaces.
    while (!fits(line)) {
      let cut = line.length - 1
      while (cut > 1 && !fits(line.slice(0, cut))) cut--
      lines.push(line.slice(0, cut))
      line = line.slice(cut)
    }
  }
  if (line) lines.push(line)
  return lines
}

/** The largest size, of those offered, at which the text fits. Lines come out about equally long. */
function fit(typed: string, sizes: number[], weight: number, maxHeight: number, leading: number, measure: Measure, width = COLUMN) {
  // 'Youth & YA' never breaks after the '&'.
  const text = typed.trim().replace(/\s+/g, " ").replace(/& /g, "&\u00a0")
  for (const size of sizes) {
    const lines = wrap(text, (line) => measure(line, size, weight) <= width)
    const longestWord = Math.max(...text.split(" ").map((word) => measure(word, size, weight)))
    const tooBig = longestWord > width || lines.length * size * leading > maxHeight
    if (tooBig && size !== sizes[sizes.length - 1]) continue
    // Narrow the column until one more line would be needed, so no word is left alone at the end.
    let balanced = lines
    for (let narrower = width - 4; narrower >= longestWord; narrower -= 4) {
      const next = wrap(text, (line) => measure(line, size, weight) <= narrower)
      if (next.length > lines.length) break
      balanced = next
    }
    return { size, lines: balanced.map((line) => line.replace(/\u00a0/g, " ")) }
  }
  throw new Error("No sizes to try")
}

const MONTHS = [
  "Enero", "Pebrero", "Marso", "Abril", "Mayo", "Hunyo",
  "Hulyo", "Agosto", "Setyembre", "Oktubre", "Nobyembre", "Disyembre",
]

export function layoutPoster(content: PosterContent, measure: Measure): PosterLayout {
  const texts: PosterText[] = []

  const { path, size } = qrPath(content.url)
  const cell = 111 / size
  const quiet = cell * 4
  const side = 111 + quiet * 2
  const frame = { x: EDGE, y: 283 - side, width: side, height: side }

  const beside = frame.x + side + 6
  const besideWidth = PAGE.width - EDGE + 3 - beside
  const instruction = fit(content.instruction, [8, 7.6, 7.2, 6.8, 6.4, 6], 800, 19.5, 1.2, measure, besideWidth)
  let baseline = frame.y + frame.height - 1
  for (const line of [...instruction.lines].reverse()) {
    texts.push({ text: line, x: beside, y: baseline, size: instruction.size, weight: 800 })
    baseline -= instruction.size * 1.2
  }
  const tara = fit("Tara!", [19, 17, 15, 13], 900, 20, 1, measure, besideWidth)
  texts.push({ text: "Tara!", x: beside, y: baseline - 1.5, size: tara.size, weight: 900 })

  const address = content.url.replace(/^https?:\/\//, "").replace(/\?.*/, "")
  const typeIt = `Ayaw ma-scan? I-type ang ${address}`
  texts.push({ text: typeIt, x: EDGE, y: 290.5, size: Math.min(4.8, COLUMN / measure(typeIt, 1, 700)), weight: 700 })

  let y = frame.y - 9
  if (content.details) {
    const details = fit(content.details, [8.5, 7.5, 6.5, 5.5], 700, 17, 1.2, measure)
    for (const line of [...details.lines].reverse()) {
      texts.push({ text: line, x: EDGE, y, size: details.size, weight: 700 })
      y -= details.size * 1.2
    }
    y -= 5
  }
  const title = fit(content.title, [25, 22, 19, 16.5, 14, 12, 10], 900, y - 70, 1, measure)
  for (const line of [...title.lines].reverse()) {
    texts.push({ text: line, x: EDGE - title.size * 0.04, y, size: title.size, weight: 900 })
    y -= title.size
  }

  // Bottom up again: month, number, weekday. The church's own poster has no weekday.
  const date = parseDay(content.day)
  const [weekday, number, month] = date
    ? [filipinoWeekday(content.day!), String(date.getUTCDate()), MONTHS[date.getUTCMonth()]]
    : ["", "CTJ", "Youth & YA"]
  const plateHeight = date ? 60 : 52
  const plateWidth = 18 + Math.max(measure(weekday, 8.5, 800), measure(number, 36, 900), measure(month, 8.5, 800))
  const plate = { x: EDGE, y: y - 5 - plateHeight, width: plateWidth, height: plateHeight }
  const inside = plate.x + 9
  const foot = plate.y + plateHeight
  texts.push(
    { text: month, x: inside, y: foot - 7, size: 8.5, weight: 800 },
    { text: number, x: inside - 1.5, y: foot - 18, size: 36, weight: 900 },
  )
  if (weekday) texts.push({ text: weekday, x: inside, y: foot - 48, size: 8.5, weight: 800 })

  // The plate hangs over the bottom edge of the print, with the church's name beside it.
  const height = foot - 20
  const nextToPlate = plate.x + plateWidth + 8
  const church = date ? ["CTJCC Marikina", "Youth & Young Adults"] : ["Come To Jesus Community", "Church of Marikina"]
  texts.push(
    { text: church[0], x: nextToPlate, y: height + 10, size: 7, weight: 800 },
    { text: church[1], x: nextToPlate, y: height + 18.5, size: 7, weight: 800 },
  )

  return {
    print: { svg: treadSvg(content.seed, { width: PAGE.width, height, tile: 10, pivot: 0.95, pivotAt: [0.82, 0.24] }), height },
    plate,
    frame,
    qr: { path, x: frame.x + quiet, y: frame.y + quiet, cell },
    texts,
  }
}
