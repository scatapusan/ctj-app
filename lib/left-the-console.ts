/**
 * Where in the console a leader was last, in this tab.
 *
 * Whoever leads a lesson taps "We met" at the end. For most people that's on My
 * page. A core leader has it in the console, and My page would only ask them who
 * they are, and for a PIN they may never have chosen. A note in the tab works from
 * every link to a lesson, without signal too, and isn't in the address that
 * people copy and send.
 */
const KEY = "ctj-console"

/** Null when they sign out. */
export function noteConsole(path: string | null) {
  try {
    if (path) window.sessionStorage.setItem(KEY, path)
    else window.sessionStorage.removeItem(KEY)
  } catch {
    // Private mode. Then they're told about My page, like everybody else.
  }
}

/** Where their "We met" is: the Lifeline they came from, or Disciples. Null for whoever didn't come from the console. */
export function theirWeMet(): string | null {
  let path: string | null = null
  try {
    path = window.sessionStorage.getItem(KEY)
  } catch {
    // As above.
  }
  if (!path) return null
  return /^\/admin\/disciples\/lifelines\/./.test(path) ? path : "/admin/disciples"
}
