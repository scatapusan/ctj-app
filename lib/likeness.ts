/**
 * How much a text is like prayers that sounded serious. It learned that from
 * made-up ones, by thousands, in scripts/serious-prayers: which words, pairs of
 * words and pieces of words are more common in those than in ordinary prayers.
 * It hears hints that no list of phrases has, and it never leaves the phone.
 */

export const BUCKETS = 8192

/** One number for any piece of text, the same everywhere (FNV-1a). Pieces share the buckets, so that what was learned stays small. */
function bucketOf(piece: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < piece.length; i++) hash = Math.imul(hash ^ piece.charCodeAt(i), 0x01000193)
  return (hash >>> 0) % BUCKETS
}

/** Longer words also count in pieces of four and five letters: 'tinutulak' and 'itinulak' have a lot in common. */
const PIECES = [4, 5]

/** What a text is made of. `words` are spelled the usual way, and `small` ones say nothing about what's next to them. */
export function bucketsOf(words: string[], small: Set<string>): number[] {
  const pieces: string[] = []
  for (const word of words) {
    pieces.push(word)
    const whole = `<${word}>`
    if (word.length >= 4) for (const long of PIECES) for (let i = 0; i + long <= whole.length; i++) pieces.push(whole.slice(i, i + long))
  }
  const telling = words.filter((word) => !small.has(word))
  for (let i = 1; i < telling.length; i++) pieces.push(`${telling[i - 1]} ${telling[i]}`)
  return [...new Set(pieces.map(bucketOf))]
}

/** What was learned: a weight for each bucket, as signed bytes in base64, and what to do with their sum. */
export interface Learned {
  weights: string
  scale: number
  bias: number
}

export class Likeness {
  private weights: Int8Array
  private scale: number
  private bias: number

  constructor({ weights, scale, bias }: Learned) {
    this.weights = Int8Array.from(atob(weights), (letter) => letter.charCodeAt(0))
    this.scale = scale
    this.bias = bias
  }

  /** More than 0 is more like it than not. */
  of(buckets: number[]): number {
    const sum = buckets.reduce((total, bucket) => total + this.weights[bucket], 0)
    return (sum * this.scale) / Math.sqrt(buckets.length || 1) + this.bias
  }
}
