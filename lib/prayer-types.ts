/** What the Pray page and the leaders' page for prayers are sent. */

export type PrayerKind = "ask" | "thanks"
/** Who the writer wants to see it. */
export type Audience = "everyone" | "leaders"
/** 'waiting' until a leader has read it. */
export type Place = "waiting" | "wall" | "leaders"
/** It names someone, or it sounds as if the writer needs help now. */
export type Reason = "names" | "help"

export interface PrayerUpdate {
  words: string
  /** "God answered." */
  answered: boolean
  day: string
}

/** What everyone sees, and nothing more: no count, nothing that waits, nothing about why. */
export interface WallPrayer {
  id: string
  kind: PrayerKind
  words: string
  day: string
  fromLeaders: boolean
  updates: PrayerUpdate[]
}

/** From the Bible, to begin or to end with. */
export interface Verse {
  words: string
  reference: string
}

export interface WallResponse {
  /** False until the database update with the prayers has run. */
  enabled: boolean
  today: string
  prayers: WallPrayer[]
}

/** The key that a phone keeps for each one it wrote. Whoever has it may change it. */
export interface PrayerKey {
  id: string
  key: string
}

/** For the phone that wrote it. */
export interface MyPrayer extends Omit<WallPrayer, "fromLeaders" | "updates"> {
  audience: Audience
  place: Place
  reason: Reason | null
  /** How many people have prayed for it. Nobody else is told. */
  prayed: number
  updates: (PrayerUpdate & { place: Place })[]
}

export interface MyPrayersResponse {
  today: string
  prayers: MyPrayer[]
}

/** For leaders. Without the count, because that's only for whoever wrote it. */
export interface LeaderPrayer extends WallPrayer {
  audience: Audience
  place: Place
  reason: Reason | null
  /** The first name of the leader who read it. */
  readBy: string | null
  /** Something in it that nobody has read yet sounds serious. */
  serious: boolean
  updates: (PrayerUpdate & { id: string; place: Place; readBy: string | null })[]
}

export interface LeaderPrayersResponse {
  enabled: boolean
  today: string
  prayers: LeaderPrayer[]
}

export interface PrayersWaiting {
  /** Prayers with something in them that no leader has read yet. */
  waiting: number
  serious: boolean
}
