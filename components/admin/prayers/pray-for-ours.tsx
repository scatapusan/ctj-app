"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLeaderData } from "@/components/admin/console"
import { PrayThrough } from "@/components/public/pray/pray-through"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { LoadError } from "@/components/ui/load-error"
import { Loading } from "@/components/ui/skeleton"
import type { LeaderPrayersResponse } from "@/lib/prayer-types"

const LIST = "/admin/prayers?view=leaders"

export function PrayForOurs() {
  const router = useRouter()
  const { data, error, reload } = useLeaderData<LeaderPrayersResponse>("/api/admin/prayers")
  const ours = data?.prayers.filter((prayer) => prayer.place === "leaders") ?? []
  if (ours.length > 0) {
    return <PrayThrough prayers={ours} today={data!.today} counted={false} onClose={() => router.replace(LIST)} />
  }
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10">
      {data ? <Empty title="Nothing here">There are no prayers that are only with the leaders.</Empty> : error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading the prayers" rows={2} />}
      <Button variant="outline" className="w-full" asChild>
        <Link href={LIST}>Back to Prayers</Link>
      </Button>
    </div>
  )
}
