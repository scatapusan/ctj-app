import type { WallPrayer } from "@/lib/prayer-types"

type Story = Pick<WallPrayer, "kind" | "updates">

export const isAnswered = ({ updates }: Pick<Story, "updates">) => updates.some((one) => one.answered)
/** What there is to do for this one: be glad with them, or ask with them. */
export const isGlad = (prayer: Story) => prayer.kind === "thanks" || isAnswered(prayer)
export const whatIDid = (prayer: Story) => (isGlad(prayer) ? "I thanked God too" : "I prayed")
