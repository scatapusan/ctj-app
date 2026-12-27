import { Suspense } from "react"
import { publicOrigin } from "@/components/admin/events/public-origin"
import { BigScreen } from "@/components/admin/live/big-screen"
import { CloseTheRest } from "@/components/admin/live/close-the-rest"
import { StillLoading } from "@/components/public/still-loading"
import { readSession } from "@/lib/admin-session"

export default async function LivePage() {
  const [session, origin] = await Promise.all([readSession(), publicOrigin()])
  return (
    <Suspense>
      {session?.screen ? <BigScreen origin={origin} /> : <CloseTheRest />}
      <StillLoading />
    </Suspense>
  )
}
