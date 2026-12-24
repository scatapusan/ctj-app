import type { Metadata } from "next"
import { FollowUp } from "@/components/admin/follow-up/follow-up"

export const metadata: Metadata = { title: "Kumustahin" }

export default function FollowUpPage() {
  return <FollowUp />
}
