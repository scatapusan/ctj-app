/**
 * For what mustn't be told apart by its size: a prayer on its way to us, from a
 * phone that only looks. A host can note how big a request was, and when. So all
 * of them are filled up to the next four thousand letters or so.
 */
const STEP = 4096
const bytes = (text: string) => new TextEncoder().encode(text).length

/** What we send. Everything about it is known, so it's as big as the next one to the letter. */
export function filledUp<T extends object>(body: T, step = STEP): T & { pad: string } {
  const short = step - (bytes(JSON.stringify({ ...body, pad: "" })) % step)
  return { ...body, pad: "-".repeat(short % step) }
}

/**
 * What comes back is made smaller on its way, as far as that goes. Random letters
 * can't be, and a few more of them hide the rest. Twice the size of what we send:
 * a phone that wrote a lot gets all of that back.
 */
export function filledUpAtRandom<T extends object>(body: T): T & { pad: string } {
  const { pad } = filledUp(body, 2 * STEP)
  return { ...body, pad: randomLetters(pad.length + Math.floor(Math.random() * 1024)) }
}

function randomLetters(count: number): string {
  let letters = ""
  while (letters.length < count) letters += crypto.randomUUID().replace(/-/g, "")
  return letters.slice(0, count)
}
