import { Suspense } from "react"
import { BigScreen } from "@/components/admin/live/big-screen"
import { StillLoading } from "@/components/public/still-loading"

export default function LivePage() {
  return (
    <Suspense>
      <BigScreen />
      <StillLoading />
    </Suspense>
  )
}
