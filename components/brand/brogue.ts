import { hash, PIVOTS, type TreadOptions } from "@/components/brand/tread"

/**
 * The same event in the other look: not the sole of the shoe but the upper. A
 * piece of leather sewn on another, its edge cut in teeth, a row of stitches,
 * punched holes along the seam, and a rosette of them where the toe is. As with
 * the tread, all of it comes from the event's id.
 */

/** The leather, the piece sewn on it, the holes and the thread. */
const HIDES = [
  ["#1C2B4B", "#26385F", "#0E172C", "#DDB07A"], // navy
  ["#D9B48A", "#CDA274", "#7C5128", "#FBF1E3"], // tan
  ["#6B2A31", "#7A353D", "#3E1318", "#E3B7A0"], // cordovan
  ["#C6D6EA", "#B4C8E1", "#55739C", "#FFFFFF"], // oxford cloth
  ["#3B4A46", "#475953", "#1F2A27", "#CFC6A2"], // loden
] as const

const f = (n: number) => String(Math.round(n * 10) / 10)

/** One smooth line through all of them. */
function through(points: [number, number][]): string {
  const at = (i: number) => points[Math.min(Math.max(i, 0), points.length - 1)]
  let d = `M${f(points[0][0])} ${f(points[0][1])}`
  for (let i = 0; i < points.length - 1; i++) {
    const [before, from, to, after] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const bend = [from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6, to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6]
    d += `C${bend.map(f).join(" ")} ${f(to[0])} ${f(to[1])}`
  }
  return d
}

export function brogueSvg(seed: string, { width: w, height: h, pivot = 0.68, tile, pivotAt }: TreadOptions): string {
  const n = hash(seed)
  const [hide, piece, hole, thread] = HIDES[n % HIDES.length]
  const [px, py] = pivotAt ?? PIVOTS[(n >>> 16) % PIVOTS.length]
  const u = (tile ?? [20, 24, 28][(n >>> 4) % 3]) / 22
  const [cx, cy] = [w * px, h * py]
  const long = Math.max(w, h)
  /** The rosette is on the piece that's sewn on, and the seam goes around it. */
  const down = py < 0.5 ? 1 : -1
  const strip = h * 4 < w

  /** How far the seam is from the rosette, for each place along the print. */
  const seams = [
    // A wing: it comes to a point, and sweeps back along both sides.
    (x: number) => h * 0.34 + (Math.sqrt(Math.hypot((x - cx) / long, 0.05)) - Math.sqrt(0.05)) * h * 0.8,
    // A cap: straight over the toe, and sewn twice.
    (x: number) => h * 0.72 - ((x - cx) / long) ** 2 * h * 0.95,
    // The side of the shoe, going up to the laces.
    (x: number) => h * 0.52 + Math.sin(((x - cx) / long) * 3.4) * h * 0.28,
  ]
  const cut = strip ? 1 : (n >>> 8) % seams.length
  const seam = strip ? (x: number) => h * 0.62 + Math.sin((x / w) * 2 * Math.PI) * h * 0.06 - (down > 0 ? cy : h - cy) : seams[cut]
  const y = (x: number) => cy + down * seam(x)

  // Closer together where the wing comes to its point.
  const reach = Math.max(cx, w - cx) + 24 * u
  const places = [-1, -0.68, -0.42, -0.22, -0.08, 0, 0.08, 0.22, 0.42, 0.68, 1].map((part) => cx + part * reach)
  /** The seam, or a line beside it. */
  const line = (beside: number) =>
    through(
      places.map((x): [number, number] => {
        const slope = y(x + 1) - y(x - 1)
        const far = Math.hypot(2, slope)
        return [x + (slope / far) * beside * down, y(x) - (2 / far) * beside * down]
      }),
    )
  const pen = (d: string, color: string, width: number, dashes = "", offset = 0) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(width)}"${dashes && ` stroke-dasharray="${dashes}"`}${offset ? ` stroke-dashoffset="${f(offset)}"` : ""}${dashes.startsWith("0 ") ? ' stroke-linecap="round"' : ""}/>`

  const edge = line(0)
  const beyond = down > 0 ? -h : 2 * h
  const holes = line(10 * u)
  const every = 17 * u
  const stitches = `${f(4.2 * u)} ${f(2.4 * u)}`

  const room = Math.min(...places.map((x) => Math.hypot(x - cx, y(x) - cy))) - 19 * u
  const r = Math.min(Math.min(w, h) * pivot * 0.6, room)
  const ring = (count: number, part: number, width: number, turn = 0) => {
    const [radius, apart] = [r * part, (2 * Math.PI * r * part) / count]
    return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(radius)}" fill="none" stroke="${hole}" stroke-width="${f(width)}" stroke-dasharray="0 ${f(apart)}" stroke-dashoffset="${f(apart * turn)}" stroke-linecap="round"/>`
  }
  const rosette =
    strip || r < 13
      ? ""
      : `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.1)}" fill="${hole}"/>` +
        ring(8, 0.3, r * 0.085, 0.5) + ring(8, 0.55, r * 0.17) + ring(16, 0.78, r * 0.075, 0.5) + ring(16, 1, r * 0.11)

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">` +
    `<rect width="${w}" height="${h}" fill="${hide}"/>` +
    `<path d="${edge}V${f(beyond)}H${f(cx - reach)}Z" fill="${piece}"/>` +
    pen(edge, piece, 4.2 * u, `${f(2.8 * u)} ${f(2.4 * u)}`) +
    pen(line(4 * u), thread, 0.9 * u, stitches) +
    (cut === 1 ? pen(line(16 * u), thread, 0.9 * u, stitches) : "") +
    pen(holes, hole, 5 * u, `0 ${f(every)}`) +
    pen(holes, hole, 2.2 * u, `0 ${f(every * 0.32)} 0 ${f(every * 0.68)}`, -every * 0.34) +
    `${rosette}</svg>`
  )
}
