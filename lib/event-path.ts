import type { RegistrationMode } from "@/lib/types"

/** The page people open for an event. A retreat has its own sign-up form. */
export const eventPath = (event: { id: string; mode: RegistrationMode }) =>
  `${event.mode === "retreat" ? "/retreat" : "/attend"}?event=${event.id}`
