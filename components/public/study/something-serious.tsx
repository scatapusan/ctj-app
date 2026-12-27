import { HELP_LINES, telHref } from "@/lib/help-lines"
import { cn } from "@/lib/utils"

/**
 * What to do when someone in the group says something serious. It goes under the
 * notes of every lesson, the leaders' own included, so nobody has to remember to
 * write it there. It gets read at nine in the evening by someone whose hands are
 * shaking: four steps, then the numbers.
 */
export function SomethingSerious() {
  return (
    <section aria-labelledby="serious" className="rounded-2xl border-2 border-foreground bg-card px-4 pb-4 pt-4">
      <h3 id="serious" className="text-[1.0625rem] font-extrabold">
        If someone tells you something serious
      </h3>
      <p className="mt-1">They may say that they&apos;re being hurt, or that they want to hurt themselves.</p>
      <ol className="mt-3 list-decimal space-y-2.5 pl-5 marker:font-extrabold">
        <li>
          <strong className="font-extrabold">Listen.</strong> Go somewhere quieter, where people can still see you. Say, &quot;Thank you for telling me.
          It&apos;s not your fault. I&apos;ll get you help.&quot; Pray with them if they want that. Don&apos;t tell them to forgive, or to go home and obey.
        </li>
        <li>
          <strong className="font-extrabold">Don&apos;t promise to keep it secret.</strong> Don&apos;t ask for details, and don&apos;t talk to the person
          they named. Don&apos;t tell the group either, not even as a prayer request.
        </li>
        <li>
          <strong className="font-extrabold">Tell your pastor right away,</strong> in person or in a call. If it&apos;s about a pastor or a leader, tell
          another adult you trust, or call one of these numbers yourself.
        </li>
        <li>
          <strong className="font-extrabold">Don&apos;t leave them alone</strong> until an adult who can keep them safe is there. If home isn&apos;t safe
          tonight, call before they go.
        </li>
      </ol>
      <div className="mt-4 border-t-2 border-muted pt-3">
        <WhoToCall />
      </div>
    </section>
  )
}

/** Who to call. On a phone, a tap on a number calls it. */
export function WhoToCall({
  toYou = false,
  hurtingThemselves = false,
}: {
  /** For the one it's about, and not for a leader. */
  toYou?: boolean
  /** Then that number comes first. */
  hurtingThemselves?: boolean
}) {
  const lines = hurtingThemselves ? [...HELP_LINES].sort((a, b) => Number(b.about === "themselves") - Number(a.about === "themselves")) : HELP_LINES
  return (
    <>
      <dl className="space-y-3">
        {lines.map(({ when, toYou: aboutYou, lines }) => (
          <div key={when}>
            <dt className="font-extrabold">{toYou ? aboutYou : when}</dt>
            {lines.map(({ who, hours, number }) => (
              <dd key={number} className={cn("flex flex-wrap items-center justify-between gap-x-4", toYou && "py-1")}>
                <span className="min-w-0 flex-[1_1_6.5rem] py-1 leading-snug text-muted-foreground">
                  {who}
                  {hours && (
                    <>
                      , <span className="whitespace-nowrap">{hours}</span>
                    </>
                  )}
                </span>
                <a
                  href={telHref(number)}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center font-extrabold tabular-nums",
                    // Very big letters stop where a whole number still fits in its box on the smallest phone.
                    toYou ? "rounded-full border-2 border-foreground bg-card px-[14px] text-[min(1.125rem,8vw)] hover:bg-secondary" : "link",
                  )}
                >
                  {number}
                </a>
              </dd>
            ))}
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground">If a number doesn&apos;t connect, try the next one, or call 911.</p>
    </>
  )
}
