"use client"

import { useEffect } from "react"
import { forgetView } from "@/components/admin/people/list-memory"

/** Going to someone's page and back keeps the search. Going to Home or the Door ends it. */
export function ForgetSearchOnLeaving() {
  useEffect(
    () => () => {
      if (!window.location.pathname.startsWith("/admin/members")) forgetView()
    },
    [],
  )
  return null
}
