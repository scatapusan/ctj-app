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
 *   finish  done: Back leaves the page, instead of offering a form that's been sent
 */
export function useSteps<S>(first: S) {
  const [step, setStep] = useState(first)
  const stack = useRef<S[]>([first])
  const unwinding = useRef(false)

  // Every step opens at its top. Left alone, the browser puts the page back
  // where the last form was scrolled to, and the pass opened halfway down.
  useEffect(() => {
    window.history.scrollRestoration = "manual"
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

  const finish = useCallback((next: S) => {
    const depth = stack.current.length - 1
    stack.current = [next]
    setStep(next)
    if (depth > 0) {
      unwinding.current = true
      window.history.go(-depth)
    }
  }, [])

  return { step, go, back, finish }
}
