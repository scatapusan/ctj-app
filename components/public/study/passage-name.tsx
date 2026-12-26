import { Fragment } from "react"

/** A passage that goes on to the next line between its parts, never inside one: '2 Corinthians 13:11-14' stays together. */
export function PassageName({ passage }: { passage: string }) {
  const parts = passage.split("; ")
  return parts.map((part, i) => (
    <Fragment key={part}>
      <span className="whitespace-nowrap">
        {part}
        {i < parts.length - 1 && ";"}
      </span>{" "}
    </Fragment>
  ))
}
