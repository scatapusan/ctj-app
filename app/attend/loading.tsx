import { PublicShell } from "@/components/public/shell"
import { Skeleton } from "@/components/ui/skeleton"

/** Shows the moment someone taps "Nandito na ako", so a slow signal doesn't look like a dead button. */
export default function AttendLoading() {
  return (
    <PublicShell action={null}>
      <div role="status" className="space-y-5">
        <Skeleton className="h-[76px] rounded-xl" />
        <Skeleton className="h-7 w-52" />
        <Skeleton className="h-9 w-3/5" />
        <Skeleton className="h-[52px] rounded-xl" />
        <Skeleton className="h-14 rounded-full" />
        <span className="sr-only">Sandali lang, nilo-load ang event</span>
      </div>
    </PublicShell>
  )
}
