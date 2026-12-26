import type { StudyBrief } from "@/lib/api-types"

/** What people send along with a lesson. Whoever sends it can still change it. */

type Shared = Pick<StudyBrief, "title" | "passage">

export const lessonPath = (slug: string) => `/study/${slug}`

/** From anybody to anybody. */
export const lessonForFriend = ({ title, passage }: Shared, link: string) => `"${title}", ${passage}. Read it here: ${link}`

/** For the group chat, before a Lifeline or a fellowship. */
export function lessonForGroup({ title, passage }: Shared, link: string, thisWeek: boolean): string {
  const what = `"${title}", ${passage}`
  return thisWeek ? `This week we're reading ${what}. Read it before we meet: ${link}` : `Let's read ${what} together. Read it before we meet: ${link}`
}
