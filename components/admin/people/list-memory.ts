import type { PersonListItem } from "@/lib/api-types"

export type ListPerson = PersonListItem & { pinUnset: boolean }

/**
 * The last list we were given, so coming back from someone's page shows it at
 * once, at the same place, while a fresh one loads. In memory only, and only
 * for the leader it was sent to.
 */
let last: { leaderId: string; people: ListPerson[] } | null = null

export function rememberPeople(leaderId: string, people: ListPerson[]) {
  last = { leaderId, people }
}

export function recallPeople(leaderId: string): ListPerson[] | null {
  return last?.leaderId === leaderId ? last.people : null
}

export function forgetPerson(memberId: string) {
  if (last) last = { ...last, people: last.people.filter((person) => person.memberId !== memberId) }
}

/**
 * Where a leader was in the list. What they typed is someone's name, often a
 * minor's, so it stays in this tab and never goes in the address.
 */
export interface ListView {
  search: string
  scroll: number
  /** The filters, as they were in the address: '?show=core', or ''. */
  filters: string
  /** Whose page they opened. */
  opened: string | null
}

const KEY = "people-list"

export function saveView(view: ListView) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(view))
  } catch {
    // Private mode. The list just starts from the top.
  }
}

export function readView(): ListView | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as ListView | null
  } catch {
    return null
  }
}

export function forgetView() {
  try {
    window.sessionStorage.removeItem(KEY)
  } catch {
    // As above.
  }
}
