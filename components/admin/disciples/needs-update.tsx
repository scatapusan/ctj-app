"use client"

import { useConsole } from "@/components/admin/console"

/** Until the discipleship and Bible study update has run, there is nowhere to keep any of this. */
export function NeedsUpdate() {
  const { isAdmin } = useConsole()
  return (
    <p className="max-w-xl rounded-xl border-2 border-dashed border-foreground px-4 py-4 text-[1.0625rem] font-semibold">
      {isAdmin
        ? "This starts once the discipleship and Bible study update has run on the database. The steps are in docs/update-december-2026.md, with the app's code."
        : "This starts once a database update has run. Ask an admin to run it."}
    </p>
  )
}
