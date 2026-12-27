"use client"

import { useEffect, useState } from "react"
import { layoutPoster, PAGE, type Measure, type PosterContent, type PosterLayout } from "@/components/admin/events/poster-layout"
import { fileNameFor } from "@/components/admin/events/planning"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { print, saveFile } from "@/lib/save-file"
import { toast } from "@/lib/toast"

/** Only the poster goes on paper, right up to its edges. */
const ON_PAPER = "@media print{@page{margin:0}header{display:none!important}main{padding:0!important}}"

const INK = "#1F2B4D"
const LINE = 1.6
const CORNER = 7

/** The letters of the youth look, whoever prints it, by the name the browser knows them as. A poster is the church's, and not one leader's. */
const fontFamily = () => getComputedStyle(document.body).getPropertyValue("--font-youth").trim() || "sans-serif"

async function makeLayout(content: PosterContent): Promise<PosterLayout> {
  const family = fontFamily()
  // Measured with another font, the lines would break in the wrong places.
  await Promise.all([700, 800, 900].map((weight) => document.fonts.load(`${weight} 100px ${family}`))).catch(() => null)
  const pen = document.createElement("canvas").getContext("2d")!
  const measure: Measure = (text, size, weight) => {
    pen.font = `${weight} 100px ${family}`
    return (pen.measureText(text).width * size) / 100
  }
  return layoutPoster(content, measure)
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("The print didn't draw"))
    image.src = src
  })
}

/** The same poster as a picture: 200 dots an inch, sharp in a chat and on paper. */
async function drawPicture({ print, plate, frame, qr, texts }: PosterLayout): Promise<Blob> {
  const scale = 200 / 25.4
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(PAGE.width * scale)
  canvas.height = Math.round(PAGE.height * scale)
  const pen = canvas.getContext("2d")!
  pen.scale(scale, scale)
  pen.fillStyle = "#fff"
  pen.fillRect(0, 0, PAGE.width, PAGE.height)

  // As an image it needs a size of its own, not a percentage.
  const sized = print.svg.replace('width="100%" height="100%"', `width="${canvas.width}" height="${Math.round(print.height * scale)}"`)
  pen.drawImage(await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`), 0, 0, PAGE.width, print.height)

  pen.fillStyle = INK
  pen.fillRect(0, print.height, PAGE.width, LINE)
  pen.strokeStyle = INK
  pen.lineWidth = LINE
  for (const box of [plate, frame]) {
    pen.beginPath()
    // arcTo, because roundRect is missing on older iPhones.
    const { x, y, width, height } = box
    pen.moveTo(x + CORNER, y)
    pen.arcTo(x + width, y, x + width, y + height, CORNER)
    pen.arcTo(x + width, y + height, x, y + height, CORNER)
    pen.arcTo(x, y + height, x, y, CORNER)
    pen.arcTo(x, y, x + width, y, CORNER)
    pen.closePath()
    pen.fillStyle = "#fff"
    pen.fill()
    pen.stroke()
  }

  pen.fillStyle = INK
  pen.textBaseline = "alphabetic"
  for (const { text, x, y, size, weight } of texts) {
    pen.font = `${weight} ${size}px ${fontFamily()}`
    pen.fillText(text, x, y)
  }
  pen.translate(qr.x, qr.y)
  pen.scale(qr.cell, qr.cell)
  pen.fill(new Path2D(qr.path))

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture came out empty"))), "image/png"),
  )
}

function Page({ layout, title }: { layout: PosterLayout; title: string }) {
  const { print, plate, frame, qr, texts } = layout
  return (
    <svg
      viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}
      role="img"
      aria-label={`Poster: ${title}`}
      style={{ fontFamily: "var(--font-youth)" }}
      className="block h-auto w-full bg-white [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:max-h-screen"
    >
      {/* Built by treadSvg from the event's id: numbers and fixed colors, no typed text. */}
      <svg x={0} y={0} width={PAGE.width} height={print.height} dangerouslySetInnerHTML={{ __html: print.svg }} />
      <rect x={0} y={print.height} width={PAGE.width} height={LINE} fill={INK} />
      {[plate, frame].map((box) => (
        <rect key={box.y} {...box} rx={CORNER} fill="#fff" stroke={INK} strokeWidth={LINE} />
      ))}
      <path d={qr.path} transform={`translate(${qr.x} ${qr.y}) scale(${qr.cell})`} fill={INK} shapeRendering="crispEdges" />
      {texts.map(({ text, x, y, size, weight }) => (
        <text key={`${x} ${y}`} x={x} y={y} fontSize={size} fontWeight={weight} fill={INK}>
          {text}
        </text>
      ))}
    </svg>
  )
}

/** The poster as it will print, with the two ways to get it out of the phone. */
export function Poster({ content, children }: { content: PosterContent; children?: React.ReactNode }) {
  const [layout, setLayout] = useState<PosterLayout | null>(null)
  const [saving, setSaving] = useState(false)
  const { seed, url, title, details, instruction, day } = content

  useEffect(() => {
    let current = true
    void makeLayout({ seed, url, title, details, instruction, day }).then((made) => current && setLayout(made))
    return () => {
      current = false
    }
  }, [seed, url, title, details, instruction, day])

  async function save() {
    if (!layout) return
    setSaving(true)
    try {
      const picture = new File([await drawPicture(layout)], `${fileNameFor(title)}.png`, { type: "image/png" })
      if (await saveFile(picture)) toast.success("Picture saved", { description: "Look in your downloads." })
    } catch {
      toast.error("Couldn't save the picture", { description: "Take a screenshot of the poster instead." })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-5 print:block lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10">
      <style>{ON_PAPER}</style>
      <div className="grid grid-cols-2 gap-3 print:hidden lg:col-start-2 lg:grid-cols-1 lg:justify-items-start">
        <Button size="lg" className="px-3 lg:px-8" disabled={!layout} onClick={print}>
          Print
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="px-3 text-base sm:text-lg lg:px-8"
          disabled={!layout}
          busy={saving}
          busyLabel="Saving"
          onClick={save}
        >
          Save as picture
        </Button>
      </div>
      <div className="overflow-hidden rounded-lg border-2 border-edge lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start print:rounded-none print:border-0">
        {layout ? (
          <Page layout={layout} title={title} />
        ) : (
          <div role="status" className="aspect-[210/297]">
            <span className="sr-only">Drawing the poster</span>
            <Skeleton className="h-full rounded-none" />
          </div>
        )}
      </div>
      <div className="space-y-2 text-[0.9375rem] text-muted-foreground print:hidden lg:col-start-2">{children}</div>
    </div>
  )
}
