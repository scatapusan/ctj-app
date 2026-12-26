import type { Metadata } from "next"
import { WithoutSignal } from "@/components/public/offline/without-signal"
import { planBriefs } from "@/lib/studies/plans"

export const metadata: Metadata = { title: "No signal", robots: { index: false } }

/** Never opened by its own address: public/sw.js shows it in place of any page that needs signal. */
export default function OfflinePage() {
  return <WithoutSignal plans={planBriefs} />
}
