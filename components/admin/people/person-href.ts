/*
 * A person's page can be opened from many places. The way back goes to where
 * their name was tapped, and not always to the list of everybody: in the
 * installed app on an iPhone there's no other Back button.
 */
const FROM = {
  disciples: { href: "/admin/disciples", label: "Disciples" },
  everyone: { href: "/admin/disciples?view=everyone", label: "Disciples" },
  names: { href: "/admin/disciples?view=names", label: "Names people wrote" },
  "follow-ups": { href: "/admin/follow-up", label: "Follow-ups" },
}
type From = keyof typeof FROM | `lifeline-${string}`

export const personHref = (memberId: string, from?: From) => `/admin/members/${memberId}${from ? `?from=${from}` : ""}`

/** Null when it was opened from the list of people, or from a link. */
export function wayBack(from: string | null): { href: string; label: string } | null {
  if (!from) return null
  const lifeline = from.match(/^lifeline-([0-9a-f-]{36})$/)
  if (lifeline) return { href: `/admin/disciples/lifelines/${lifeline[1]}`, label: "Lifeline" }
  return Object.hasOwn(FROM, from) ? FROM[from as keyof typeof FROM] : null
}
