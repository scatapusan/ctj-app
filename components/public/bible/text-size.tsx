"use client"

import { useEffect } from "react"
import { useReady } from "@/components/public/check-in/use-ready"
import { keep, useKept } from "@/lib/bible/on-this-phone"

const SIZES = ["1.0625rem", "1.1875rem", "1.375rem", "1.625rem"]
const NORMAL = 1

/**
 * Runs as the page is read, before the words are on screen. Our own code can
 * take seconds on weak signal, and by then someone is in the middle of a verse.
 */
const straightAway = `try {
  var size = ${JSON.stringify(SIZES)}[localStorage.getItem("ctj-text-size")]
  if (size) document.head.insertAdjacentHTML("beforeend", "<style>:root{--reading:" + size + "}</style>")
} catch (error) {}`

/** How big the Bible's words are on this phone. */
export function TextSize() {
  const arrived = useReady()
  const kept = Number(useKept("ctj-text-size") ?? NORMAL)
  const size = SIZES[kept] ? kept : NORMAL
  useEffect(() => {
    if (arrived) document.documentElement.style.setProperty("--reading", SIZES[size])
  }, [arrived, size])
  return (
    <div role="group" aria-label="Text size" className="-mr-2.5 flex print:hidden">
      {!arrived && <script dangerouslySetInnerHTML={{ __html: straightAway }} />}
      <Step label="Smaller text" className="text-[1.0625rem]" disabled={size === 0} onClick={() => keep("ctj-text-size", String(size - 1))} />
      <Step label="Bigger text" className="text-[26px]" disabled={size === SIZES.length - 1} onClick={() => keep("ctj-text-size", String(size + 1))} />
    </div>
  )
}

function Step({ label, className, disabled, onClick }: { label: string; className: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled}
      onClick={() => !disabled && onClick()}
      className={`grid size-11 place-items-center rounded-full font-black leading-none hover:bg-muted active:bg-muted aria-disabled:text-border ${className}`}
    >
      A
    </button>
  )
}
