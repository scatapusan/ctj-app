import type { Metadata } from "next"
import { PageHeader } from "@/components/admin/shell"
import { Blocks } from "@/components/guide/blocks"
import { Passage } from "@/components/public/bible/passage"
import { LeaderNotes } from "@/components/public/study/lesson-parts"
import { SomethingSerious } from "@/components/public/study/something-serious"
import { PrintButton } from "@/components/ui/print-button"
import { formatRef } from "@/lib/bible/refs"
import { TOPICS } from "@/lib/bible/topics"
import { readForThePastor } from "@/lib/guide"
import { readLesson, type Reading } from "@/lib/studies/reading"
import { inSeries } from "@/lib/studies/series"
import { SERIES_ABOUT, STARTERS, type Starter } from "@/lib/studies/starters"

export const metadata: Metadata = { title: "The ready-made lessons on paper" }

/**
 * All the ready-made lessons in one go, for a pastor who has to read them before
 * anyone else does and has no sign-in: on paper, or as a PDF in a message. Each
 * lesson starts on a new page and ends with room for what they think of it. Most
 * of them fit on one, so it's 45 pages to read and not 65.
 */
export default async function AllReadyLessonsPage() {
  const series = await Promise.all(
    inSeries(STARTERS).map(async ({ series, lessons }) => ({
      name: series!,
      lessons: await Promise.all(lessons.map(async (lesson) => ({ lesson, reading: await readLesson(lesson) }))),
    })),
  )
  const decide = await readForThePastor()
  return (
    <div className="mx-auto max-w-3xl">
      <div className="print:hidden">
        <PageHeader title="The ready-made lessons, for your pastor" back={{ href: "/admin/studies", label: "Lessons" }}>
          <PrintButton />
        </PageHeader>
        <div className="mb-8 space-y-2 text-[1.0625rem]">
          <p>
            All {STARTERS.length} of them, with the passages and the notes for whoever leads. What only your pastor can decide comes first. It&apos;s about
            45 pages.
          </p>
          <p>
            Would your pastor rather read it on a phone or a laptop? Tap <strong className="font-extrabold">Print</strong>, choose{" "}
            <strong className="font-extrabold">Save as PDF</strong> where it asks for a printer, and send that. On an iPhone, tap the share button at the top of
            that window.
          </p>
        </div>
      </div>

      <header className="hidden text-[10.5pt] leading-normal print:block">
        <p className="font-bold">CTJCC Marikina, Youth &amp; Young Adults</p>
        <h1 className="title-xl mt-1">{STARTERS.length} Bible lessons, to read before they&apos;re used</h1>
        <p className="mt-3">
          These were drafted with AI. Nobody outside the leaders sees one until it has been read and added. Under each lesson, tick whether it&apos;s
          good, or write what should change. Then give it back to the leader who brought it. The Bible text is the Berean Bible (BSB).
        </p>
        <ul className="mt-4 space-y-1">
          {series.map(({ name, lessons }) => (
            <li key={name}>
              <strong className="font-extrabold">{name}</strong>, {lessons.length} lessons. {SERIES_ABOUT[name]}
            </li>
          ))}
        </ul>
        <p className="mb-3 mt-8">Under every lesson, whoever is leading also finds this. Which name and number should they call at your church?</p>
        <SomethingSerious />
      </header>

      <section className="mb-14 space-y-6 print:mb-0 print:break-before-page print:space-y-3">
        <h2 className="title-xl">{decide.title}</h2>
        <Blocks blocks={decide.intro} />
        {decide.sections.map(({ id, title, blocks }) => (
          <section key={id} className="space-y-2">
            <h3 className="title-lg print:break-after-avoid">{title}</h3>
            <Blocks blocks={blocks} />
          </section>
        ))}
      </section>

      <div className="space-y-14 print:space-y-0">
        {series.flatMap(({ name, lessons }) =>
          lessons.map(({ lesson, reading }) => <OnPaper key={lesson.slug} lesson={lesson} reading={reading} of={`${name}, ${lesson.position} of ${lessons.length}`} />),
        )}
      </div>

      <FirstInTheSearch />
    </div>
  )
}

/** 'gods will' is how people type it, and 'God's will' is how it's written. */
const inWriting = (typed: string) =>
  typed
    .replace(/\b(god|jesus|lord|noah|david|goliath|babel|bible|christ|christmas|easter|samaritan|proverbs)(s?)\b/g, (_, name: string, s: string) => name[0].toUpperCase() + name.slice(1) + (s && "'s"))
    .replace(/\b(father|mother)s day\b/, "$1's day")
    .replace(/^./, (first) => first.toUpperCase())

/** Chosen by hand, and people look here on hard days. So whoever answers for what's taught gets to see all of them. */
const FirstInTheSearch = () => (
  <section className="mt-14 space-y-3 border-t-2 border-foreground pt-6 print:mt-0 print:break-before-page print:border-0 print:pt-0">
    <h2 className="title-xl">What comes first in the Bible search</h2>
    <p className="print:text-[10pt]">
      When someone looks for one of these in the app&apos;s Bible, these verses come first, and then every verse with that word in it. They were picked with
      AI, too. Cross out what doesn&apos;t belong, and write what does.
    </p>
    <ul className="gap-8 space-y-1.5 text-[0.9375rem] sm:columns-2 print:columns-3 print:gap-5 print:space-y-1 print:text-[8.5pt] print:leading-[1.3]">
      {TOPICS.map(([asked, ...refs]) => (
        <li key={asked} className="break-inside-avoid">
          <strong className="font-extrabold">{inWriting(asked.split(", ")[0])}</strong>: {refs.join(", ")}
        </li>
      ))}
    </ul>
  </section>
)

function OnPaper({ lesson, reading, of }: { lesson: Starter; reading: Reading; of: string }) {
  const { title, passage, bigIdea, opener, questions, liveIt, prayer, leaderNotes } = lesson
  return (
    <article className="space-y-5 border-t-2 border-foreground pt-6 print:break-before-page print:space-y-2.5 print:border-0 print:pt-0 print:text-[10pt] print:leading-[1.4]">
      <header>
        <p className="text-[0.9375rem] font-bold text-accent">{of}</p>
        <h2 className="title-xl break-words print:text-[1.75rem]">{title}</h2>
        <p className="font-semibold text-muted-foreground">{passage}</p>
        <p className="title-md mt-2 print:mt-1">{bigIdea}</p>
      </header>
      {opener && <Part name="Start">{opener}</Part>}
      <section>
        <h3 className="title-md">Read</h3>
        <div className="mt-1 space-y-3 print:columns-2 print:gap-8">
          {reading.passages.map(({ ref, parts }) => (
            <div key={formatRef(ref)}>
              {reading.passages.length > 1 && <h4 className="font-extrabold text-accent">{formatRef(ref)}</h4>}
              <Passage parts={parts} className="space-y-2 text-base leading-normal print:text-[9pt] print:leading-[1.4]" />
            </div>
          ))}
        </div>
      </section>
      <section>
        <h3 className="title-md print:break-after-avoid">Talk about it</h3>
        <ol className="mt-1 list-decimal space-y-1.5 pl-6 marker:font-extrabold print:space-y-1">
          {questions.map((question) => (
            <li key={question} className="print:break-inside-avoid">
              {question}
            </li>
          ))}
        </ol>
      </section>
      {liveIt && <Part name="Live it">{liveIt}</Part>}
      {prayer && <Part name="Pray">{prayer}</Part>}
      {reading.memoryVerse && (
        <Part name="Learn it">
          {reading.memoryVerse.text} ({reading.memoryVerse.verse})
        </Part>
      )}
      {leaderNotes && (
        <section>
          <h3 className="title-md print:break-after-avoid">For whoever is leading</h3>
          <div className="mt-1">
            <LeaderNotes notes={leaderNotes} />
          </div>
        </section>
      )}
      {/* With its name, for when it lands on a page of its own, and for a photo of only this. */}
      <div className="hidden rounded-lg border-2 border-foreground px-3 pb-3 pt-2 print:block print:break-inside-avoid">
        <p className="flex gap-x-5 font-extrabold">
          {title}
          <span className="shrink-0">
            <ToTick /> Good as it is
          </span>
          <span className="shrink-0">
            <ToTick /> Change this:
          </span>
        </p>
        {[1, 2].map((line) => (
          <span key={line} className="block h-6 border-b border-border" />
        ))}
      </div>
    </article>
  )
}

const ToTick = () => <span aria-hidden="true" className="mr-0.5 inline-block size-[0.85em] border-2 border-foreground align-[-0.08em]" />

/** On paper its name goes in the same line, like this: "Live it. Pick one thing". */
const Part = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <section className="print:break-inside-avoid">
    <h3 className="title-md print:mr-1.5 print:inline print:text-[1em] print:after:content-['.']">{name}</h3>
    <p className="mt-1 whitespace-pre-line break-words print:inline">{children}</p>
  </section>
)
