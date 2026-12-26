import { PublicShell } from "@/components/public/shell"
import { Skeleton } from "@/components/ui/skeleton"
import { canSendMail } from "@/lib/mail"

/** Shows the moment someone taps "Leaders", so a slow signal doesn't look like a dead button. */
export default function LoginLoading() {
  return (
    <PublicShell action={null}>
      <div role="status" className="space-y-5 pt-2">
        <Skeleton className="h-9 w-3/5" />
        <Skeleton className="h-[52px] rounded-xl" />
        {!canSendMail() && <Skeleton className="h-[52px] rounded-xl" />}
        <Skeleton className="h-14 rounded-full" />
        <span className="sr-only">Loading the sign-in</span>
      </div>
    </PublicShell>
  )
}
