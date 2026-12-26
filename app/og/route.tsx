import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { treadSvg } from "@/components/brand/tread"
import { onAPlate } from "@/components/public/study/passage-plate"
import { monthName, parseDay, startTimeLabel, weekday } from "@/lib/manila"
import { getPublicEvent } from "@/lib/public-events"
import { findLesson } from "@/lib/studies/public"

/**
 * The picture a link shows in the group chat: ?event= has the event's print, its
 * name and its date, and ?study= the lesson's print, its title and its passage.
 * ?pray is for the Pray page.
 * Without one a shared link is a line of gray text.
 *
 * Never a photo of anyone, and never who is going.
 */
export const runtime = "nodejs"

interface Card {
  /** What the print is made from. */
  seed: string
  name: string
  details: string
  /** On the print: a line, a big number, a line. */
  plate: (string | undefined)[] | null
}

const CHURCH: Card = { seed: "ctj-marikina", name: "Come and join us!", details: "Check in, see what's next, sign up", plate: null }
const PRAY: Card = { seed: "pray", name: "Let's pray for each other", details: "Ask for prayer, or thank God. Without your name.", plate: null }
const STUDY: Card = { seed: "the-word", name: "Study the Bible with us", details: "Lessons, reading plans and the whole Bible", plate: null }

/** Null when there's no such event for the public, undefined when we couldn't look. */
async function eventCard(id: string): Promise<Card | null | undefined> {
  const event = await getPublicEvent(id)
  if (!event) return event
  const day = parseDay(event.day)
  return {
    seed: event.id,
    name: event.name,
    details:
      [startTimeLabel(event.startTime), event.location].filter(Boolean).join(" · ") ||
      (event.mode === "retreat" ? "Sign up now" : "See you there"),
    plate: day && [weekday(event.day), `${day.getUTCDate()}`, monthName(event.day)],
  }
}

/** The same for a lesson. A draft isn't there for the public either. */
async function lessonCard(slug: string): Promise<Card | null | undefined> {
  const found = await findLesson(slug)
  if (!found) return found
  const { title, passage, bigIdea } = found.lesson
  const plate = onAPlate(passage)
  return {
    seed: slug,
    name: title,
    details: bigIdea && bigIdea.length <= 120 ? bigIdea : passage,
    plate: plate && [plate.book, plate.chapter, plate.more ? "and more" : plate.verses],
  }
}

const SIZE = { width: 1200, height: 630 }
const INK = "#1F2B4D"
const PAPER = "#FFFDF6"

const font = (file: string) => readFile(join(process.cwd(), "app", "fonts", file))
const dataUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const id = params.get("event")
  // Without a lesson it's for the Study page itself.
  const slug = params.get("study")
  const found = slug ? await lessonCard(slug) : id ? await eventCard(id) : null
  const [black, bold] = await Promise.all([font("Gabarito-Black.ttf"), font("Gabarito-Bold.ttf")])

  const { seed, name, details, plate } = found ?? (params.has("pray") ? PRAY : slug === null ? CHURCH : STUDY)
  const print = treadSvg(seed, { width: 440, height: 630, tile: 42, pivot: 0.74, pivotAt: [0.62, 0.26] })
  const [above, big = "", below] = plate ?? []

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: PAPER, color: INK, fontFamily: "Gabarito" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 40px 60px 64px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 30, fontWeight: 700, color: "#56618A" }}>
            <div
              style={{
                width: 76,
                height: 76,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 38,
                border: `4px solid ${INK}`,
                background: "#FFC53D",
                color: INK,
                fontSize: 27,
                fontWeight: 900,
              }}
            >
              CTJ
            </div>
            CTJCC Marikina Youth &amp; Young Adults
          </div>
          <div
            style={{
              display: "flex",
              fontSize: name.length > 80 ? 54 : name.length > 42 ? 72 : name.length > 24 ? 88 : 104,
              fontWeight: 900,
              lineHeight: 1,
              letterSpacing: "-0.03em",
            }}
          >
            {name}
          </div>
          <div style={{ display: "flex", fontSize: 38, fontWeight: 700 }}>{details}</div>
        </div>
        <div style={{ width: 440, display: "flex", position: "relative", borderLeft: `6px solid ${INK}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" src={dataUri(print)} width={440} height={630} style={{ position: "absolute", top: 0, left: 0 }} />
          {plate && (
            <div
              style={{
                position: "absolute",
                left: 40,
                bottom: 44,
                display: "flex",
                flexDirection: "column",
                padding: "16px 28px 22px",
                border: `6px solid ${INK}`,
                borderRadius: 28,
                background: PAPER,
                fontSize: 34,
                fontWeight: 700,
                lineHeight: 1.1,
              }}
            >
              <span>{above}</span>
              {big && <span style={{ fontSize: big.length > 3 ? 96 : 132, fontWeight: 900, letterSpacing: "-0.04em", lineHeight: 0.98 }}>{big}</span>}
              {below && <span>{below}</span>}
            </div>
          )}
        </div>
      </div>
    ),
    {
      ...SIZE,
      fonts: [
        { name: "Gabarito", data: black, weight: 900 },
        { name: "Gabarito", data: bold, weight: 700 },
      ],
      // Nobody should keep the picture we make up when we couldn't look it up.
      headers: { "Cache-Control": found === undefined ? "no-store" : "public, max-age=3600, stale-while-revalidate=86400" },
    },
  )
}
