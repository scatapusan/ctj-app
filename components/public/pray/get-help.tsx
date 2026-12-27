import { WhoHelps } from "@/components/public/pray/who-helps"
import { isLifeOrDeath, whatIsSerious } from "@/lib/sounds-serious"

/** The numbers, with the one that fits what they wrote on top. It brings all of the phrases along, so where there are no words to go by, it's only WhoHelps. */
export function GetHelp({ words, children }: { words: string; children?: React.ReactNode }) {
  return <WhoHelps sounds={isLifeOrDeath(words) ? "life or death" : whatIsSerious(words) === "themselves" ? "hurting themselves" : undefined}>{children}</WhoHelps>
}
