import { PublicShell } from "@/components/public/shell"
import { Skeleton } from "@/components/ui/skeleton"

/** Shows the moment someone taps "My page", so a slow signal doesn't look like a dead button. */
export default function MeLoading() {
  return (
    <PublicShell tab="me" action={null}>
      <div role="status" className="space-y-5">
        <Skeleton className="h-9 w-3/5" />
        <Skeleton className="h-[52px] rounded-xl" />
        <Skeleton className="h-14 rounded-full" />
        <span className="sr-only">Loading My page</span>
      </div>
    </PublicShell>
  )
}
