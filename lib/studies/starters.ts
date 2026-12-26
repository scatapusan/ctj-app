import lessons from "@/content/lessons.json"
import type { StudyText } from "@/lib/api-types"

/**
 * Ready-made lessons, so nobody has to start from a blank page on a Friday
 * night. The words are in content/lessons.json. Server only: it's a lot of text
 * for a phone that will show one of them.
 *
 * They were drafted with AI, in plain English for people from 12 up, and the
 * leaders' screens say so. None of them shows on the Study page until a leader
 * has read it and added it to our own library, where it can be changed.
 */
export interface Starter extends StudyText {
  slug: string
  series: string
  position: number
  bigIdea: string
}

export type StarterBrief = Pick<Starter, "slug" | "series" | "position" | "title" | "passage" | "bigIdea">

/** What each series is for, in the order they're listed. */
export const SERIES_ABOUT: Record<string, string> = {
  "First steps": "For someone who is new to this. Good for two people.",
  "Real life": "Friends, family, worry, love. Each one stands on its own.",
  "I am": "Who Jesus says he is, in the book of John.",
  "Follow me": "For people who are ready to walk with someone else.",
}

export const STARTERS: Starter[] = lessons

export const starterBySlug = (slug: string) => STARTERS.find((lesson) => lesson.slug === slug) ?? null

export const starterBriefs = (): StarterBrief[] =>
  STARTERS.map(({ slug, series, position, title, passage, bigIdea }) => ({ slug, series, position, title, passage, bigIdea }))
