import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { treadSvg } from "@/components/brand/tread"
import { monthName, parseDay, startTimeLabel, weekday } from "@/lib/manila"
import { getPublicEvent } from "@/lib/public-events"

/**
 * The picture a link shows in the group chat: the event's print, its name and
 * its date. Without one a shared link is a line of gray text.
 *
 * Never a photo of anyone, and never who is going.
 */
export const runtime = "nodejs"

const SIZE = { width: 1200, height: 630 }
const INK = "#1F2B4D"
const PAPER = "#FFFDF6"

const font = (file: string) => readFile(join(process.cwd(), "app", "fonts", file))
const dataUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("event")
  const event = id ? await getPublicEvent(id) : null
  const [black, bold] = await Promise.all([font("Gabarito-Black.ttf"), font("Gabarito-Bold.ttf")])

  const name = event?.name ?? "Come and join us!"
  const day = event && parseDay(event.day)
  const print = treadSvg(event?.id ?? "ctj-marikina", {
    width: 440,
    height: 630,
    tile: 42,
    pivot: 0.74,
    pivotAt: [0.62, 0.26],
  })
  const details = event
    ? [startTimeLabel(event.startTime), event.location].filter(Boolean).join(" · ") ||
      (event.mode === "retreat" ? "Sign up now" : "See you there")
    : "Check in, see what's next, sign up"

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
              fontSize: name.length > 42 ? 72 : name.length > 24 ? 88 : 104,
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
          {day && (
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
              <span>{weekday(event.day)}</span>
              <span style={{ fontSize: 132, fontWeight: 900, letterSpacing: "-0.04em", lineHeight: 0.98 }}>{day.getUTCDate()}</span>
              <span>{monthName(event.day)}</span>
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
      // Nobody should keep the picture we make up when the event couldn't be looked up.
      headers: { "Cache-Control": event === undefined ? "no-store" : "public, max-age=3600, stale-while-revalidate=86400" },
    },
  )
}
