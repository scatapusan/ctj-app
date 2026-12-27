import { WhoToCall } from "@/components/public/study/something-serious"

/**
 * For whoever wrote something that sounds serious, or is reading the psalms for
 * hard days. Nobody knows who they are, so nobody can go to them. All we can do
 * is ask them to come. The numbers are high up: on a small phone, somebody who
 * is about to hurt themselves shouldn't have to look for them.
 */
export function WhoHelps({
  sounds,
  children,
}: {
  /** What puts one of the numbers on top. GetHelp finds that out from their words. */
  sounds?: "life or death" | "hurting themselves"
  /** What's different each time: before it's sent, after, and once a leader has read it. */
  children?: React.ReactNode
}) {
  return (
    <div className="space-y-4 text-[1.0625rem] leading-relaxed [text-wrap:pretty]">
      <div className="space-y-2.5">
        {/* Before anything else that we have to say. */}
        {sounds === "life or death" && (
          <p>
            <strong className="font-extrabold">If somebody&apos;s life is in danger, call 911 now.</strong> Stay with them if it&apos;s safe, and pray while help is on the way.
          </p>
        )}
        {children}
        {sounds !== "life or death" && <p>If someone is hurting you, or you want to hurt yourself, please don&apos;t carry it alone.</p>}
      </div>
      <div className="rounded-2xl border-2 border-edge bg-card px-4 pb-1 pt-3.5 text-base leading-normal text-foreground">
        <h2 className="title-md mb-2.5">You can call someone now</h2>
        <WhoToCall toYou hurtingThemselves={sounds === "hurting themselves"} />
      </div>
      <p>
        Or go to a leader or another grown-up you trust, today. <strong className="font-extrabold">&ldquo;I need help&rdquo; is enough to say.</strong>{" "}
        You&apos;re not in trouble.
      </p>
      <p>Is it about a friend? Tell a grown-up you trust, even if your friend asked you not to.</p>
    </div>
  )
}
