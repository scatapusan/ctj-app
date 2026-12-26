/**
 * Where to get help in the Philippines, for the lessons' notes and wherever else
 * the app says it. Checked in December 2026: 1383 is the government's line for
 * children, and 911 passes calls about children on to it. 1553 is easiest to
 * reach from a landline.
 *
 * docs/leaders-guide.md has the same numbers. A test compares them.
 */
export interface HelpLine {
  who: string
  /** Not there around the clock. */
  hours?: string
  number: string
}

interface HelpFor {
  when: string
  /** The same, said to the one it's about. */
  toYou: string
  about?: "themselves"
  lines: HelpLine[]
}

export const HELP_LINES: HelpFor[] = [
  { when: "Someone is in danger right now", toYou: "You're in danger right now", lines: [{ who: "Emergency", number: "911" }] },
  {
    when: "A child is being hurt",
    toYou: "Someone is hurting you",
    lines: [
      { who: "Makabata", number: "1383" },
      { who: "Bantay Bata", hours: "7\u00a0AM to 7\u00a0PM", number: "163" },
    ],
  },
  {
    when: "Someone wants to hurt themselves",
    toYou: "You want to hurt yourself",
    about: "themselves",
    lines: [
      { who: "National Center for Mental Health", number: "0917 899 8727" },
      { who: "The same, from a landline", number: "1553" },
    ],
  },
]

export const telHref = (number: string) => `tel:${number.replace(/ /g, "")}`
