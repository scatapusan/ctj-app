import { Suspense } from "react"
import { BigScreen } from "@/components/admin/live/big-screen"

export default function LivePage() {
  return (
    <Suspense>
      <BigScreen />
    </Suspense>
  )
}
