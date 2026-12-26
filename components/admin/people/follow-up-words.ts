import type { FollowUpAction } from "@/lib/api-types"

/** What each saved tap reads like, with the leader who made it. A parent may ask to see these. */
const DID: Record<FollowUpAction, (by: string) => string> = {
  claimed: (by) => `${by} said they'll reach out`,
  messaged: (by) => `${by} sent a message`,
  replied: (by) => `They replied to ${by}`,
  coming: (by) => `They told ${by} they're coming`,
  not_now: (by) => `${by} noted that they'd rather not be messaged for now`,
  moved: (by) => `${by} noted that they moved`,
  wrong_number: (by) => `${by} found the number is wrong`,
  disciples: (by) => `${by} became their discipler`,
  lifeline: (by) => `${by} added them to a Lifeline`,
}

export const whatHappened = ({ action, by }: { action: FollowUpAction; by: string }) => DID[action](by)
