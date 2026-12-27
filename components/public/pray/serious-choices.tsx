import { CheckRow } from "@/components/ui/checkbox"

/** What someone chose for words that sound serious. Neither is on unless they say so. */
export interface SeriousChoice {
  /** Asked again, and not ticked: the one they're afraid of may use this phone too. */
  rememberedAnyway: boolean
  /** Whether it's for everyone too. They're telling the leaders. */
  everyoneAnyway: boolean
}
export const NOTHING_CHOSEN: SeriousChoice = { rememberedAnyway: false, everyoneAnyway: false }

/** Asked before something serious goes out. */
export function SeriousChoices({
  value: { rememberedAnyway, everyoneAnyway },
  onChange,
  wall,
}: {
  value: SeriousChoice
  onChange: (value: Partial<SeriousChoice>) => void
  /**
   * Whether it may go on the wall, and as what. An update there stands under their
   * prayer, which is on this phone, so then there's nothing more to ask.
   */
  wall: "prayer" | "update" | null
}) {
  const withTheirPrayer = wall === "update" && everyoneAnyway
  return (
    <>
      {wall && (
        <CheckRow checked={everyoneAnyway} onCheckedChange={(everyoneAnyway) => onChange({ everyoneAnyway })}>
          <span className="block font-extrabold">Put it on the wall too</span>
          <span className="mt-0.5 block font-medium">
            {!everyoneAnyway
              ? "Only our leaders will see it."
              : withTheirPrayer
                ? "Everyone can see it under your prayer, once a leader has read it. Whoever uses this phone can find it under “Yours”."
                : "Everyone can see it, once a leader has read it."}
          </span>
        </CheckRow>
      )}
      {!withTheirPrayer && (
        <CheckRow checked={rememberedAnyway} onCheckedChange={(rememberedAnyway) => onChange({ rememberedAnyway })}>
          <span className="block font-extrabold">Remember it on this phone</span>
          <span className="mt-0.5 block font-medium">
            {rememberedAnyway
              ? "You can see under “Yours” when our leaders have read it. Whoever else uses this phone can open it too."
              : "Nobody will find it on this phone. You won't see when our leaders have read it."}
          </span>
        </CheckRow>
      )}
    </>
  )
}

/** Said once it's sent. Without a way to reach them, all we can do is hope that they come. */
export const WhatLeadersCanDo = ({ reachable }: { reachable: boolean }) => (
  <p>
    {reachable
      ? "Our leaders will read it and pray for you, and they can reach you the way you wrote. Please don't wait for that if you need someone now."
      : "Our leaders will read it and pray for you. But they can't see who you are, so they can't come to you."}
  </p>
)
