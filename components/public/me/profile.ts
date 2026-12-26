import { api } from "@/lib/api-client"
import type { MyCircle } from "@/lib/api-types"
import type { Member } from "@/lib/types"

/** What the PIN opens. Lives in memory only, and goes when the page locks. */
export interface Profile {
  /** The day it was opened. */
  today?: string
  member: Member
  /** Events they came to, oldest first. */
  events: { id: string; name: string; day: string }[]
  /** Null until the discipleship update has run, and when it couldn't be read. */
  circle: MyCircle | null
  circleFailed?: boolean
}

export const openProfile = (memberId: string, pin: string) =>
  api<Profile>("/api/attend/profile", { method: "POST", body: { memberId, pin } })
