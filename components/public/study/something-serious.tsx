/**
 * What to do when someone in the group says something serious. It goes under the
 * notes of every lesson, the leaders' own included, so nobody has to remember to
 * write it there. On a phone, a tap on a number calls it.
 *
 * Checked in December 2026: 1383 is the government's line for children, and 911
 * passes calls about children on to it. Bantay Bata answers from 7 AM to 7 PM.
 */
const NUMBERS: { when: string; who: string; numbers: [shown: string, dialed: string][] }[] = [
  { when: "Someone is in danger right now", who: "Emergency", numbers: [["911", "911"]] },
  { when: "A child is being hurt", who: "Makabata, or Bantay Bata from 7\u00a0AM to 7\u00a0PM", numbers: [["1383", "1383"], ["163", "163"]] },
  {
    when: "Someone wants to hurt themselves",
    who: "National Center for Mental Health",
    numbers: [["1553", "1553"], ["0917 899 8727", "+639178998727"]],
  },
]

export function SomethingSerious() {
  return (
    <section aria-labelledby="serious" className="rounded-2xl border-2 border-foreground bg-card px-4 pb-2 pt-4">
      <h3 id="serious" className="text-[1.0625rem] font-extrabold">
        If someone tells you something serious
      </h3>
      <div className="mt-2 space-y-2">
        <p>
          Someone may say that they&apos;re being hurt, or that they want to hurt themselves. Don&apos;t promise to keep it secret, and don&apos;t handle
          it alone. Say, &quot;Thank you for telling me. I&apos;ll help you find help.&quot;
        </p>
        <p>
          Stay with them, and tell your pastor the same day. If it&apos;s about a pastor or a leader, tell someone else you trust, or call one of these
          yourself.
        </p>
      </div>
      <dl className="mt-3 divide-y-2 divide-muted border-t-2 border-muted">
        {NUMBERS.map(({ when, who, numbers }) => (
          <div key={when} className="flex flex-wrap items-center justify-between gap-x-4 py-1.5">
            <dt className="min-w-0 py-1">
              <span className="block font-extrabold">{when}</span>
              <span className="block text-[15px] font-semibold text-muted-foreground">{who}</span>
            </dt>
            <dd className="flex gap-4">
              {numbers.map(([shown, dialed]) => (
                <a key={dialed} href={`tel:${dialed}`} className="link inline-flex min-h-11 items-center whitespace-nowrap font-extrabold tabular-nums">
                  {shown}
                </a>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
