/**
 * Type as big as the words allow. The library that draws the picture breaks
 * lines by itself, but can't say how big the letters may be. So we measure them
 * here, and give it lines that are ready.
 */

/** Room between lines, and between letters, in parts of the letters' size. */
export const LINE = 1.04
export const TRACK = -0.02

export type Measure = (text: string) => number

/** How wide words are at size 1, from the font's own tables. */
export function measureWith(font: Buffer): Measure {
  const tables = new Map<string, number>()
  for (let i = 0; i < font.readUInt16BE(4); i++) {
    const entry = 12 + i * 16
    tables.set(font.toString("latin1", entry, entry + 4), font.readUInt32BE(entry + 8))
  }
  const [head, hhea, hmtx, cmap] = ["head", "hhea", "hmtx", "cmap"].map((name) => tables.get(name)!)
  const unitsPerEm = font.readUInt16BE(head + 18)
  const lastWidth = font.readUInt16BE(hhea + 34) - 1

  // Format 4: letters in runs, each with how far its glyphs are from its codes.
  let map = cmap
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 4 + i * 8 + 4)
    if (font.readUInt16BE(at) === 4) map = at
  }
  const runs = font.readUInt16BE(map + 6) / 2
  const glyphOf = (code: number) => {
    for (let i = 0; i < runs; i++) {
      if (code > font.readUInt16BE(map + 14 + i * 2)) continue
      const start = font.readUInt16BE(map + 16 + (runs + i) * 2)
      if (code < start) return 0
      const delta = font.readUInt16BE(map + 16 + (2 * runs + i) * 2)
      const offsetAt = map + 16 + (3 * runs + i) * 2
      const offset = font.readUInt16BE(offsetAt)
      return ((offset ? font.readUInt16BE(offsetAt + offset + (code - start) * 2) : code) + delta) & 0xffff
    }
    return 0
  }

  const widths = new Map<string, number>()
  const widthOf = (letter: string) => {
    let width = widths.get(letter)
    if (width === undefined) {
      width = font.readUInt16BE(hmtx + Math.min(glyphOf(letter.charCodeAt(0)), lastWidth) * 4) / unitsPerEm + TRACK
      widths.set(letter, width)
    }
    return width
  }
  return (text) => [...text].reduce((sum, letter) => sum + widthOf(letter), 0)
}

/** The words in lines no wider than `room`. Null when one of them is too wide by itself. */
function breakLines(text: string, room: number, measure: Measure): string[] | null {
  const lines = [""]
  // A line may also end after a dash: 'came down from heaven—the Son of Man'.
  for (const word of text.split(/(?<=[ —])/)) {
    if (measure(word.trimEnd()) > room) return null
    if (measure((lines.at(-1) + word).trimEnd()) > room) lines.push("")
    lines[lines.length - 1] += word
  }
  return lines.map((line) => line.trimEnd())
}

/** The biggest letters that fit, in lines about as long as each other. */
export function setType(
  text: string,
  measure: Measure,
  { width, height, largest }: { width: number; height: number; largest: number },
): { size: number; lines: string[] } {
  let size = largest
  let lines = breakLines(text, width / size, measure)
  while (!lines || lines.length * size * LINE > height) {
    size -= 2
    lines = breakLines(text, width / size, measure)
  }
  // Pull the edge in for as long as it takes no extra line, or the last one may be a single word.
  for (let room = width / size; ; room *= 0.98) {
    const even = breakLines(text, room * 0.98, measure)
    if (!even || even.length > lines.length) break
    lines = even
  }
  return { size, lines }
}
