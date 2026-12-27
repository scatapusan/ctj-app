import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import manifest from "@/app/manifest"
import nextConfig from "@/next.config.mjs"
import { GET as launchPicture } from "@/app/install/launch/route"

/** A phone that finds one wrong size in here doesn't install the app, and doesn't say why. */
const app = manifest()
const inPublic = (src: string) => join(process.cwd(), "public", src)
/** Width and height, from the start of the file. */
const sizeOf = (png: Buffer) => `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`

describe("what a phone is told about the app", () => {
  const pictures = [...app.icons!, ...app.screenshots!, ...app.shortcuts!.flatMap(({ icons }) => icons!)]

  it.each(pictures.map(({ src, sizes, type }) => [src, sizes, type]))("has %s, at the size it says", (src, sizes, type) => {
    expect(existsSync(inPublic(src!))).toBe(true)
    expect(sizeOf(readFileSync(inPublic(src!)))).toBe(sizes)
    expect(type).toBe("image/png")
  })

  it("has an icon to show, one to cut a shape out of, and one in a single color", () => {
    const sizes = (purpose?: string) => app.icons!.filter((icon) => icon.purpose === purpose).map((icon) => icon.sizes)
    expect(sizes()).toEqual(["192x192", "512x512"])
    expect(sizes("maskable")).toEqual(["192x192", "512x512"])
    expect(sizes("monochrome")).toEqual(["512x512"])
  })

  it("stands in the head of every page, for every phone", () => {
    // Next sends it later, in the body, to whoever isn't in this list. Phones don't look there.
    for (const phone of [
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
    ]) {
      expect(nextConfig.htmlLimitedBots).toEqual(expect.any(RegExp))
      expect(nextConfig.htmlLimitedBots!.test(phone)).toBe(true)
    }
  })

  it("stays the same app, whatever its first page is called later", () => {
    expect(app).toMatchObject({ id: "/", start_url: "/", scope: "/", display: "standalone" })
  })

  it("only has shortcuts to pages there are", () => {
    for (const { url } of app.shortcuts!) {
      const page = url.replace(/\?.*/, "").replace("/admin/", "/admin/(dashboard)/")
      expect(existsSync(join(process.cwd(), "app", page, "page.tsx")), url).toBe(true)
    }
  })
})

describe("the picture while the app starts on an iPhone", () => {
  const ask = (query: string) => launchPicture(new Request(`https://ctj.example/install/launch?${query}`))

  it("is exactly as big as the screen", async () => {
    const answer = await ask("w=750&h=1334")
    expect(answer.headers.get("Content-Type")).toBe("image/png")
    expect(sizeOf(Buffer.from(await answer.arrayBuffer()))).toBe("750x1334")
  })

  it("isn't drawn for a screen that nobody has", async () => {
    for (const query of ["", "w=750", "w=99999&h=99999", "w=750.5&h=1334", "w=-1&h=1334", "w=x&h=y"]) expect((await ask(query)).status, query).toBe(404)
  })
})
