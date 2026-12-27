import { whatIsSerious } from "@/lib/sounds-serious"
import { WhoToCall } from "@/components/public/study/something-serious"

/**
 * For whoever wrote something that sounds serious, or is reading the psalms for
 * hard days. Nobody knows who they are, so nobody can go to them. All we can do
 * is ask them to come. The numbers are high up: on a small phone, somebody who
 * is about to hurt themselves shouldn't have to look for them.
 */
export function GetHelp({
  words = "",
  children,
}: {
  /** What they wrote. The number that fits it best is on top. */
  words?: string
  /** What's different each time: before it's sent, after, and once a leader has read it. */
  children?: React.ReactNode
}) {
  return (
    <div className="space-y-4 text-[1.0625rem] leading-relaxed [text-wrap:pretty]">
      <div className="space-y-2.5">
        {children}
        <p>If someone is hurting you, or you want to hurt yourself, please don&apos;t carry it alone.</p>
      </div>
      <div className="rounded-2xl border-2 border-foreground bg-card px-4 pb-1 pt-3.5 text-base leading-normal text-foreground">
        <h2 className="title-md mb-2.5">You can call someone now</h2>
        <WhoToCall toYou hurtingThemselves={whatIsSerious(words) === "themselves"} />
      </div>
      <p>
        Or go to a leader or another grown-up you trust, today. <strong className="font-extrabold">&ldquo;I need help&rdquo; is enough to say.</strong>{" "}
        You&apos;re not in trouble.
      </p>
      <p>Is it about a friend? Tell a grown-up you trust, even if your friend asked you not to.</p>
    </div>
  )
}
