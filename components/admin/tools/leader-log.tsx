"use client"

import { useState } from "react"
import { useLeaderData } from "@/components/admin/console"
import { whatHappened } from "@/components/admin/tools/log-words"
import { Button } from "@/components/ui/button"
import { LoadError } from "@/components/ui/load-error"
import { Loading } from "@/components/ui/skeleton"
import type { LogResponse } from "@/lib/api-types"
import { momentLabel } from "@/lib/manila"

const PAGE = 15

export function LeaderLog() {
  const { data, error, reload } = useLeaderData<LogResponse>("/api/admin/log")
  const [shown, setShown] = useState(PAGE)

  if (!data) return error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading what leaders did" rows={3} />
  if (!data.enabled) return <p className="text-[0.9375rem]">This starts once the database update has run.</p>
  if (data.entries.length === 0) {
    return <p className="text-[0.9375rem]">Nothing yet. Downloads, deletes and changes to who has access will be listed here.</p>
  }
  return (
    <>
      <ul className="divide-y-2 divide-disabled border-y-2 border-disabled">
        {data.entries.slice(0, shown).map((entry) => (
          <li key={entry.id} className="py-2.5 text-[0.9375rem] leading-snug">
            <span className="break-words font-semibold">{whatHappened(entry)}</span>
            <time dateTime={entry.at} className="block text-sm tabular-nums text-muted-foreground">
              {momentLabel(entry.at)}
            </time>
          </li>
        ))}
      </ul>
      {shown < data.entries.length && (
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setShown(shown + PAGE)}>
          Show more
        </Button>
      )}
    </>
  )
}
