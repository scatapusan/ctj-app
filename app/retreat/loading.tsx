import { PublicShell } from "@/components/public/shell"
import { Skeleton } from "@/components/ui/skeleton"

export default function Loading() {
  return (
    <PublicShell wide>
      <div role="status" className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
        <span className="sr-only">Loading the retreat</span>
        <Skeleton className="h-[21rem] w-full rounded-2xl" />
        <div className="mt-6 space-y-4 lg:mt-0">
          <Skeleton className="h-9 w-3/5" />
          <Skeleton className="h-[52px] w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-full" />
        </div>
      </div>
    </PublicShell>
  )
}
