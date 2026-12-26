import type { Metadata } from "next"
import { Reader } from "@/components/public/offline/reader"
import { WithoutSignal } from "@/components/public/offline/without-signal"
import { planBriefs } from "@/lib/studies/plans"

export const metadata: Metadata = { title: "Bible", robots: { index: false } }

/** Never opened by its own address: public/sw.js shows it at the address of a chapter. */
export default function OfflineChapterPage() {
  return <Reader notHere={<WithoutSignal plans={planBriefs} />} />
}
