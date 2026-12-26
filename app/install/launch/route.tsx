import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"

/**
 * GET /install/launch?w=1170&h=2532: what an iPhone shows while the app starts,
 * for one size of screen (see in-the-app.tsx). Our mark, on the paper that the
 * first page then has.
 */
export const runtime = "nodejs"

/** From the smallest iPhone to a little more than the largest. Nobody gets to order a picture as big as a wall. */
const between = (typed: string | null, least: number, most: number) => {
  const size = Number(typed)
  return Number.isInteger(size) && size >= least && size <= most ? size : null
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const width = between(searchParams.get("w"), 640, 2064)
  const height = between(searchParams.get("h"), 1136, 3000)
  if (!width || !height) return new Response("No screen has that size.", { status: 404 })

  const disc = Math.round(width * 0.32)
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#FFFDF6" }}>
        <div
          style={{
            width: disc,
            height: disc,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: disc / 2,
            border: `${Math.round(disc * 0.05)}px solid #1F2B4D`,
            background: "#FFC53D",
            color: "#1F2B4D",
            fontFamily: "Gabarito",
            fontSize: disc * 0.35,
            fontWeight: 900,
          }}
        >
          CTJ
        </div>
      </div>
    ),
    {
      width,
      height,
      fonts: [{ name: "Gabarito", data: await readFile(join(process.cwd(), "app", "fonts", "Gabarito-Black.ttf")), weight: 900 }],
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    },
  )
}
