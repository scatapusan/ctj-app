import type { LogEntry } from "@/lib/api-types"

/** "Paolo Mendoza downloaded the list for Youth & YA Retreat" */
export function whatHappened({ by, action, person, event }: Pick<LogEntry, "by" | "action" | "person" | "event">): string {
  // A name is missing once the person or event has been deleted.
  const who = person ?? "someone since deleted"
  const what = event ?? "an event since deleted"
  switch (action) {
    case "export_event":
      return `${by} downloaded the list for ${what}`
    case "export_person":
      return `${by} saved the record of ${who}`
    case "export_photos":
      return `${by} downloaded the baby photos from ${what}`
    case "delete_photos":
      return `${by} deleted the baby photos from ${what}`
    case "sync_sheet":
      return `${by} copied everything to the Google Sheet`
    case "delete_member":
      return `${by} deleted a person`
    case "delete_event":
      return `${by} deleted an event`
    case "delete_lesson":
      return `${by} deleted a lesson`
    case "delete_prayer":
      return `${by} deleted a prayer`
    case "delete_prayers":
      return `${by} deleted several prayers at once`
    case "cancel_registration":
      return `${by} cancelled a sign-up: ${who}, ${what}`
    case "grant_admin":
      return `${by} made ${who} an admin`
    case "remove_admin":
      return `${by} removed ${who} as an admin`
    case "grant_core":
      return `${by} made ${who} a core leader`
    case "remove_core":
      return `${by} removed ${who} as a core leader`
    case "reset_pin":
      return `${by} reset the PIN of ${who}`
    case "new_pin":
      return `${by} chose a new PIN with a code from their email`
    case "change_email":
      return `${by} changed the email of ${who}`
    case "invite_leader":
      return `${by} invited ${who} as a leader`
  }
}
