/** How much of it a verse needs. Less than this, and 'love my wifi' finds something for everyone. */
const ENOUGH = 0.3
/** And with this much of it, that's the verse. */
const MOST_OF_IT = 0.6

/**
 * The verses that have the most of what somebody typed: its words, and its words
 * side by side. 'Greater is' says far more about which verse they mean than 'is'
 * does, so whatever is rare in the Bible counts for more. 'I feel' is rare too,
 * but it says nothing about what they feel, so a verse needs one of the `telling`
 * words as well.
 *
 * `having` says in which verses a word is, and `lines` are all of them, each with
 * a space in front and behind. `found` are the ones they see already. What comes
 * back are places in `lines`, the nearest first.
 */
export function nearest(
  lines: string[],
  having: (word: string) => number[],
  { words, telling, most, found }: { words: string[]; telling: string[]; most: number; found: (at: number) => boolean },
): { at: number[]; nearly: boolean } {
  const scores = new Map<number, number>()
  let all = 0
  const count = (those: number[]) => {
    const weight = Math.log(lines.length / (those.length || 1))
    for (const i of those) scores.set(i, (scores.get(i) ?? 0) + weight)
    all += weight
  }
  const where = new Map([...new Set(words)].map((word) => [word, having(word)]))
  for (const those of where.values()) count(those)
  for (const pair of new Set(words.slice(1).map((word, i) => `${words[i]} ${word}`))) {
    const [first, second] = pair.split(" ").map((word) => where.get(word)!)
    count((first.length < second.length ? first : second).filter((i) => lines[i].includes(` ${pair} `)))
  }
  const near = [...scores]
    .filter(([i, score]) => score > all * ENOUGH && !found(i) && (telling.length === 0 || telling.some((word) => lines[i].includes(` ${word} `))))
    .sort((a, b) => b[1] - a[1])
    .slice(0, most)
  return { at: near.map(([i]) => i), nearly: near.length > 0 && near[0][1] > all * MOST_OF_IT }
}
