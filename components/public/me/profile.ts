import { api } from "@/lib/api-client"
import type { Member } from "@/lib/types"

/** What the PIN opens. Lives in memory only, and goes when the page locks. */
export interface Profile {
  member: Member
  /** Events they came to, oldest first. */
  events: { id: string; name: string; day: string }[]
}

export const openProfile = (memberId: string, pin: string) =>
  api<Profile>("/api/attend/profile", { method: "POST", body: { memberId, pin } })
