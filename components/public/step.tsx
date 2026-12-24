"use client"

import { useEffect, useRef } from "react"

/**
 * One step of a flow. Opens with its question, and moves focus there, so
 * someone using TalkBack hears where they are instead of silence.
 */
export function Step({
  title,
  children,
  intro,
  /** Off for the very first screen: the page load already announces it. */
  announce = true,
}: {
  title: React.ReactNode
  intro?: React.ReactNode
  announce?: boolean
  children: React.ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!announce) return
    heading.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [announce])
  return (
    <section>
      <h1 ref={heading} tabIndex={-1} className="title-xl outline-none">
        {title}
      </h1>
      {intro && <p className="mt-2 text-muted-foreground">{intro}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}
