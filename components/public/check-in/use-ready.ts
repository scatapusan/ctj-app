import { useSyncExternalStore } from "react"

const never = () => () => {}

/**
 * False until the page's code has arrived. On weak signal the page can be read
 * seconds before that, and a form sent in between just reloads the page and
 * loses what was typed.
 */
export const useReady = () => useSyncExternalStore(never, () => true, () => false)
