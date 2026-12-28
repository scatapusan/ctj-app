import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { LOOKS, WIDTH } from "@/app/verse/looks"
import { LINE, TRACK, measureWith } from "@/app/verse/set-type"
import { asQuote, MOST_ON_A_PICTURE } from "@/lib/bible/quote"
import { formatVerses } from "@/lib/bible/refs"
import { readPassages } from "@/lib/bible/text"
import { FIRST, isOurs, TAGALOG, versionById } from "@/lib/bible/versions"

/**
 * A verse as a picture, for a story or a post:
 * /verse?ref=John+3:16&shape=story&look=2
 *
 * &in=kjv is for another of our Bibles. Only their words can ever be on it. A
 * picture goes places without us, so for the Tagalog one it says whose words those
 * are, and that anyone may share them under the same license. The address says which verse, and nothing in it is drawn, or anyone could put
 * their own words under the church's name.
 */
export const runtime = "nodejs"

const font = (file: string) => readFile(join(process.cwd(), "app", "fonts", file))

export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams
  const typed = asked.get("ref") ?? ""
  const version = asked.get("in") ?? FIRST
  if (!isOurs(version)) return new Response("We only make pictures of Bibles that are free for everyone.", { status: 404 })
  const read = typed.length <= 120 ? await readPassages(typed, version) : null
  if (!read) return new Response("That verse isn't in the Bible.", { status: 404 })
  const quote = asQuote(read.flatMap(({ parts }) => parts))
  if (quote.length > MOST_ON_A_PICTURE) return new Response("That's too long for a picture. Choose fewer verses.", { status: 400 })

  const [black, bold] = await Promise.all([font("Gabarito-Black.ttf"), font("Gabarito-Bold.ttf")])
  const measure = measureWith(black)
  const reference = `${formatVerses(read.map(({ ref }) => ref))}${version === FIRST ? "" : ` ${versionById(version).short}`}`
  const story = asked.get("shape") !== "square"
  const height = story ? 1920 : 1080
  const look = LOOKS[Number(asked.get("look"))] ?? LOOKS[0]
  const { behind, words, foot } = look({ height, story, quote, reference, measure })

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}">${behind}</svg>`
  // An opening quote mark hangs in the margin, as far as there's room, so the letters line up.
  const hang = /^[“‘]/.test(quote) ? Math.min(measure(quote[0]) * words.size, words.margin - 30) : 0
  const rights = version === TAGALOG && "© Biblica, CC BY-SA 4.0"
  const referenceSize = Math.min(foot.stacked ? 60 : 54, (foot.width - (foot.stacked ? 0 : rights ? 330 : 260)) / measure(reference))

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Gabarito" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} width={WIDTH} height={height} />
        <div
          style={{
            position: "absolute",
            left: words.left,
            top: words.top,
            display: "flex",
            flexDirection: "column",
            color: words.color,
            fontSize: words.size,
            fontWeight: 900,
            lineHeight: LINE,
            letterSpacing: `${TRACK}em`,
            whiteSpace: "nowrap",
          }}
        >
          {words.lines.map((line, i) => (
            <div key={i} style={{ display: "flex", marginLeft: i === 0 ? -hang : 0 }}>
              {line}
            </div>
          ))}
        </div>
        <div
          style={{
            position: "absolute",
            left: foot.left,
            top: foot.top,
            width: foot.width,
            display: "flex",
            flexDirection: foot.stacked ? "column" : "row",
            alignItems: foot.stacked ? "flex-start" : "center",
            justifyContent: "space-between",
            whiteSpace: "nowrap",
          }}
        >
          <div style={{ display: "flex", color: foot.color, fontSize: referenceSize, fontWeight: 900, letterSpacing: `${TRACK}em` }}>{reference}</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: foot.stacked ? "flex-start" : "flex-end", color: foot.small, fontSize: 30, fontWeight: 700 }}>
            <div style={{ display: "flex" }}>CTJCC Marikina</div>
            {rights && <div style={{ display: "flex", fontSize: 24 }}>{rights}</div>}
          </div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height,
      fonts: [
        { name: "Gabarito", data: black, weight: 900 },
        { name: "Gabarito", data: bold, weight: 700 },
      ],
      // The same address always draws the same picture.
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    },
  )
}
