import { Fragment } from "react"

/** A passage that goes on to the next line between its parts, never inside one: '2 Corinthians 13:11-14' stays together. */
export function PassageName({ passage }: { passage: string }) {
  return passage.split("; ").map((part, i) => (
    <Fragment key={part}>
      {i > 0 && "; "}
      <span className="whitespace-nowrap">{part}</span>
    </Fragment>
  ))
}
