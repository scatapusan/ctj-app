import type { MyPrayer, Place } from "@/lib/prayer-types"

/** Where a prayer is, said to whoever wrote it. */
export function whereItIs({ audience, place, reason }: Pick<MyPrayer, "audience" | "place" | "reason">): string {
  const forLeaders = audience === "leaders"
  if (place === "waiting") return `A leader will read it soon. ${forLeaders ? "Nobody else will see it." : "Then it goes on the wall."}`
  if (place === "wall") return reason === "names" ? "It's on the wall. A leader took out a name first." : "It's on the wall."
  if (forLeaders) return "The leaders are praying for this. Nobody else can see it."
  if (reason === "names") return "The leaders are praying for this. It isn't on the wall, because it names someone."
  return "The leaders are praying for this. They kept it off the wall, because it's private."
}

export const whereTheUpdateIs: Record<Place, string> = {
  waiting: "A leader will read it soon.",
  wall: "It's on the wall.",
  leaders: "Only the leaders see this one.",
}

/** "9 people prayed for this." Nothing when nobody has yet, because that isn't news. */
export function howManyPrayed({ kind, prayed }: Pick<MyPrayer, "kind" | "prayed">): string | null {
  if (prayed === 0) return null
  return `${prayed === 1 ? "1 person" : `${prayed} people`} ${kind === "thanks" ? "thanked God with you" : "prayed for this"}.`
}
