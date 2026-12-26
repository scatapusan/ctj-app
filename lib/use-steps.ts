"use client"

import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Steps of a form, where the phone's Back button means the step before.
 *
 * Without this, pressing Back halfway through a sign-up left the site and lost
 * everything typed.
 *
 *   go      the next step; Back returns to this one
 *   back    the same as pressing Back
 *   finish  done: Back leaves the page, instead of offering a form that's been sent.
 *           Given two, they're on the second, and Back goes to the first
 */
export function useSteps<S>(first: S) {
  const [step, setStep] = useState(first)
  const stack = useRef<S[]>([first])
  const unwinding = useRef(false)

  // Every step opens at its top. Left alone, the browser puts the page back
  // where the last form was scrolled to, and the pass opened halfway down.
  useEffect(() => {
    window.history.scrollRestoration = "manual"
    // Phones reload a tab they dropped. The browser still knows which step this
    // was, but we start again at the first, and Back has to count from there.
    window.history.replaceState({ ...window.history.state, step: 0 }, "")
    return () => {
      window.history.scrollRestoration = "auto"
    }
  }, [])

  useEffect(() => {
    function onPop(event: PopStateEvent) {
      const depth = Number((event.state as { step?: number } | null)?.step ?? 0)
      if (unwinding.current) {
        unwinding.current = false
        return
      }
      const last = stack.current.length - 1
      // Forward, to a step that has since been thrown away: stay where we are.
      if (depth >= last) return
      stack.current = stack.current.slice(0, depth + 1)
      setStep(stack.current[depth])
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  const go = useCallback((next: S) => {
    stack.current = [...stack.current, next]
    window.history.pushState({ step: stack.current.length - 1 }, "")
    setStep(next)
  }, [])

  const back = useCallback(() => window.history.back(), [])

  const finish = useCallback((next: S, onTop?: S) => {
    const steps = onTop === undefined ? [next] : [next, onTop]
    const from = stack.current.length
    stack.current = steps
    setStep(steps[steps.length - 1])
    // Only ever one or the other: going back takes a moment, and a step added
    // meanwhile would end up in the wrong place.
    if (from > steps.length) {
      unwinding.current = true
      window.history.go(steps.length - from)
    } else if (from < steps.length) {
      window.history.pushState({ step: 1 }, "")
    }
  }, [])

  return { step, go, back, finish }
}
