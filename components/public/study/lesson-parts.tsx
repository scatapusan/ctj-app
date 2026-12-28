import { EventPrint } from "@/components/brand/event-print"
import { Elsewhere } from "@/components/public/bible/elsewhere"
import { InEither } from "@/components/public/bible/in-either"
import { Passage } from "@/components/public/bible/passage"
import { MemoryVerse } from "@/components/public/study/memory-verse"
import { PassageAgain } from "@/components/public/study/passage-again"
import { PassageName } from "@/components/public/study/passage-name"
import { PassagePlate } from "@/components/public/study/passage-plate"
import type { StudyText } from "@/lib/api-types"
import { formatRef } from "@/lib/bible/refs"
import { langOf, TAGALOG, type PublishedVersion } from "@/lib/bible/versions"
import type { InOneBible, Reading } from "@/lib/studies/reading"

/*
 * The parts of a lesson, in the order a group goes through them. The Study page
 * shows them to everybody, and the leaders' library shows the same ones: what a
 * leader reads before adding a lesson is what people will get.
 *
 * Printed, it's a handout for a table without phones: the passage in two columns,
 * lines to write on, and nothing that only works on a screen.
 */

/** Room to write, on paper only. */
function Lines({ count }: { count: number }) {
  return (
    <span aria-hidden="true" className="hidden print:block">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="block h-7 border-b border-border" />
      ))}
    </span>
  )
}

/** Its print, its name, and the one thing to go home with. */
export function LessonHead({
  slug,
  lesson,
  above,
  children,
}: {
  slug: string
  lesson: StudyText
  /** A line over the title: where it belongs. */
  above?: React.ReactNode
  /** What can be done with it. Not on paper. */
  children?: React.ReactNode
}) {
  return (
    <header className="lg:grid lg:grid-cols-2 lg:items-center lg:gap-x-12">
      <div className="relative -mx-4 border-y-2 border-edge lg:mx-0 lg:overflow-hidden lg:rounded-2xl lg:border-2 print:mx-0 print:overflow-hidden print:rounded-lg print:border-2">
        <EventPrint seed={slug} width={390} height={190} pivotAt={[0.84, 0.16]} className="h-[clamp(9rem,42vw,12rem)] lg:h-60 print:h-14" />
        <PassagePlate passage={lesson.passage} className="absolute bottom-4 left-4 print:hidden" />
      </div>
      <div className="pt-5 lg:pt-0 print:pt-4">
        {above && <p className="mb-1 flex flex-wrap items-center gap-2 text-[0.9375rem] font-bold text-accent">{above}</p>}
        <h1 className="title-xl break-words lg:text-[2.75rem]">{lesson.title}</h1>
        <p className="mt-2 text-[1.0625rem] font-semibold text-muted-foreground">
          <PassageName passage={lesson.passage} />
        </p>
        {lesson.bigIdea && <p className="title-lg mt-4 break-words [text-wrap:pretty] print:mt-2">{lesson.bigIdea}</p>}
        {children && <div className="mt-5 print:hidden">{children}</div>}
      </div>
    </header>
  )
}

/**
 * Start, Read, Talk about it, Live it, Pray, and the verse to learn. Whatever is
 * empty is left out. On a laptop the passage stays beside the questions.
 */
export function LessonParts({ lesson, reading, lent }: { lesson: StudyText; reading: Reading; /** The publishers' Bibles that open here. */ lent?: PublishedVersion[] }) {
  const { opener, questions, liveIt, prayer } = lesson
  return (
    <div className="space-y-9 lg:grid lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-12 lg:gap-y-9 lg:space-y-0 print:space-y-5">
      {opener && (
        <section aria-labelledby="start" className="lg:col-start-2">
          <h2 id="start" className="title-lg">
            Start
          </h2>
          <p className="mt-2 break-words text-[1.1875rem] font-semibold leading-snug">{opener}</p>
        </section>
      )}

      {reading.passages.length > 0 && (
        <section
          aria-labelledby="read"
          className="-mx-4 border-y-2 border-edge bg-card px-4 pb-4 pt-5 lg:sticky lg:top-6 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:rounded-2xl lg:border-2 lg:px-6 print:mx-0 print:border-0 print:p-0"
        >
          {/* People come straight here from their pass, so it says what they're reading. Several each have their own name below. */}
          <h2 id="read" className="title-lg scroll-mt-5">
            Read {reading.passages.length === 1 && <span className="whitespace-nowrap text-muted-foreground">{lesson.passage}</span>}
          </h2>
          <LessonPassage
            reading={reading}
            className="mt-3 print:columns-2 print:gap-8"
            textClass="print:text-[10.5pt] print:leading-normal"
            below={(inTagalog) => (
              <div className="mt-5 border-t-2 border-muted pt-3 print:mt-2 print:border-0 print:pt-0 print:text-xs">
                <Elsewhere refs={reading.passages.map(({ ref }) => ref)} lent={lent} inTagalog={inTagalog} />
              </div>
            )}
          />
        </section>
      )}

      <div className="space-y-9 lg:col-start-2 print:space-y-5">
        {questions.length > 0 && (
          <section aria-labelledby="talk">
            <h2 id="talk" className="title-lg print:break-after-avoid">
              Talk about it
            </h2>
            <ol className="mt-4 space-y-6 print:space-y-3">
              {questions.map((question, i) => (
                <li key={i} className="flex gap-3.5 print:break-inside-avoid">
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-edge bg-primary text-primary-foreground font-black tabular-nums leading-none"
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words pt-1 text-[1.1875rem] font-semibold leading-snug print:text-base">
                    {question}
                    <Lines count={2} />
                  </span>
                </li>
              ))}
            </ol>
            {reading.passages.length > 0 && (
              // Follows the questions along the bottom of the screen, above the tab bar.
              <div className="pointer-events-none sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 mt-4 flex justify-end lg:hidden print:hidden">
                <PassageAgain passage={lesson.passage} className="pointer-events-auto shadow-pop-sm">
                  <LessonPassage reading={reading} />
                </PassageAgain>
              </div>
            )}
          </section>
        )}

        {liveIt && (
          <section aria-labelledby="live" className="rounded-2xl border-2 border-dashed border-edge bg-secondary px-4 py-4 print:break-inside-avoid">
            <h2 id="live" className="title-lg">
              Live it
            </h2>
            <p className="mt-2 whitespace-pre-line break-words text-[1.0625rem] print:text-base">{liveIt}</p>
            <Lines count={1} />
          </section>
        )}

        {prayer && (
          <section
            aria-labelledby="pray"
            className="on-ink rounded-2xl bg-foreground px-4 py-5 text-background print:break-inside-avoid print:bg-transparent print:p-0 print:text-foreground"
          >
            <h2 id="pray" className="title-lg">
              Pray
            </h2>
            <p className="mt-2 whitespace-pre-line break-words text-[1.0625rem] leading-relaxed print:text-base">{prayer}</p>
          </section>
        )}

        {reading.memoryVerse && <MemoryVerse {...reading.memoryVerse} tagalog={reading.inTagalog?.memoryVerse?.text} />}
      </div>
    </div>
  )
}

interface PassageLook {
  className?: string
  textClass?: string
}

/** The words themselves, in English or in Tagalog. `below` comes under either. */
export function LessonPassage({ reading, below, ...look }: { reading: Pick<Reading, "passages" | "inTagalog">; below?: (inTagalog: boolean) => React.ReactNode } & PassageLook) {
  return (
    <InEither
      english={
        <>
          <Stretches passages={reading.passages} {...look} />
          {below?.(false)}
        </>
      }
      tagalog={
        reading.inTagalog && (
          <>
            <Stretches passages={reading.inTagalog.passages} lang={langOf(TAGALOG)} {...look} />
            {below?.(true)}
          </>
        )
      }
    />
  )
}

/** Several stretches each get their name. */
function Stretches({ passages, lang, className, textClass }: { passages: InOneBible["passages"]; lang?: string } & PassageLook) {
  return (
    <div className={className}>
      {passages.map(({ ref, parts }, i) => (
        <div key={formatRef(ref)} className={i > 0 ? "mt-6" : undefined}>
          {passages.length > 1 && <h3 className="mb-1.5 text-[0.9375rem] font-extrabold text-accent">{formatRef(ref)}</h3>}
          <Passage parts={parts} lang={lang} className={textClass} />
        </div>
      ))}
    </div>
  )
}

/** For whoever is leading. An empty line starts a new paragraph. */
export function LeaderNotes({ notes }: { notes: string }) {
  return (
    <div className="space-y-3">
      {notes.split(/\n\s*\n/).map((paragraph, i) => (
        <p key={i} className="whitespace-pre-line break-words">
          {paragraph}
        </p>
      ))}
    </div>
  )
}
