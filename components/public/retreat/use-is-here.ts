"use client"

import { useEffect, useRef } from "react"

/**
 * True for as long as this step is on screen. Someone can press Back while a
 * reply is on its way, and it must not then land on the next person.
 */
export function useIsHere() {
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  return here
}
