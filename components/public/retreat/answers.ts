import type { RetreatAnswers } from "@/components/public/find-me"
import { ageGroup } from "@/lib/insights"
import { ageOn } from "@/lib/manila"
import { dialable } from "@/lib/mobile"
import type { RetreatCategory, RetreatSelection } from "@/lib/types"
import { isEmail } from "@/lib/validate"

/** Everything the form can hold. What it asks for depends on who is filling it in. */
export interface Answers {
  firstName: string
  lastName: string
  nickname: string
  birthdate: string
  mobile: string
  address: string
  email: string
  /** Only what they tapped themselves. Until then it follows the birthday. */
  choice: RetreatSelection | null
  guardianName: string
  guardianNumber: string
}

export type Problems = Partial<Record<keyof Answers | "photo" | "consent" | "guardianConsent", string>>

export interface Asking {
  /** Nobody on file yet: ask for their name and how to reach them too. */
  isNew: boolean
  /** Correcting a sign-up that's already there. Holds what doesn't need giving again. */
  onFile: RetreatAnswers | null
  /** Known to be a core leader. Only decides which option starts out picked. */
  knownCore: boolean
  eventDay: string
}

/** What follows from the answers so far. Ages count on the day of the retreat. */
export function readAnswers(answers: Answers, { eventDay, knownCore, onFile }: Asking) {
  const age = ageOn(answers.birthdate, eventDay)
  const group = ageGroup(answers.birthdate, eventDay)
  const byAge: RetreatCategory | null = group === "youth" || group === "ya" ? group : null
  const selection = answers.choice ?? (knownCore ? "core" : byAge)
  const category: RetreatCategory | null = selection === "core" ? byAge : selection
  return {
    selection,
    category,
    tooYoung: group === "kids",
    minor: age !== null && age < 18,
    asksPhoto: selection === "ya" || selection === "core",
    needsPhoto: selection === "ya" && !onFile?.has_baby_photo,
  }
}

interface Extras {
  hasPhoto: boolean
  consent: boolean
  guardianConsent: boolean
  /** A birthday was started but isn't a date yet. */
  birthdayUnfinished: boolean
}

/** What still has to be fixed, in the order it appears on the page. */
export function findProblems(answers: Answers, asking: Asking, extras: Extras): Problems {
  const { isNew, onFile } = asking
  const { selection, minor, needsPhoto } = readAnswers(answers, asking)
  const problems: Problems = {}
  const blank = (key: keyof Answers) => !answers[key]?.trim()

  if (isNew) {
    if (blank("firstName")) problems.firstName = "I-type ang first name mo."
    if (blank("lastName")) problems.lastName = "I-type ang last name mo."
  }
  if (!answers.birthdate) {
    problems.birthdate = extras.birthdayUnfinished
      ? "Kulang pa ang birthday. Kailangan ang day, month, at year."
      : "Ilagay ang birthday mo."
  }
  if (isNew) {
    // Some twelve-year-olds don't have a phone. Their guardian's number is asked for below.
    if (blank("mobile") ? !minor : !dialable(answers.mobile)) {
      problems.mobile = blank("mobile") ? "Ilagay ang cellphone number mo." : "I-check ang number. Dapat parang 0917 123 4567."
    }
    if (!isEmail(answers.email.trim())) {
      problems.email = blank("email") ? "Ilagay ang email mo." : "I-check ang email. Dapat parang bea@gmail.com."
    }
  }
  if (!selection) problems.choice = "Pumili ng isa."
  if (minor) {
    // With a guardian on file both can be left alone, but a new name with the
    // old person's number would be worse than either.
    const leaveAsIs = onFile?.has_guardian && blank("guardianName") && blank("guardianNumber")
    if (!leaveAsIs) {
      if (blank("guardianName")) problems.guardianName = "Ilagay ang pangalan ng parent o guardian mo."
      if (blank("guardianNumber")) problems.guardianNumber = "Ilagay ang number nila."
      else if (!dialable(answers.guardianNumber)) problems.guardianNumber = "I-check ang number. Dapat parang 0917 123 4567."
    }
  }
  if (needsPhoto && !extras.hasPhoto) problems.photo = "Kailangan ng photo ng YA / Singles."
  if (!onFile) {
    if (!extras.consent) problems.consent = "Kailangan ang tick na 'to para makapag-sign up."
    if (minor && !extras.guardianConsent) problems.guardianConsent = "Magpaalam muna, tapos i-tick 'to."
  }
  return problems
}
