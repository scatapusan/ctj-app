/**
 * Teaches the app what a prayer sounds like when someone needs help:
 *
 *   node scripts/serious-prayers/train.mjs           tries it out, on voices it hasn't heard
 *   node scripts/serious-prayers/train.mjs --save    learns from all of them, and writes lib/learned-likeness.ts
 *
 * examples.json has made-up prayers in many voices. Nobody ever wrote one of
 * them in the app, and what people do write there is never used for this. To
 * teach it more, add a voice with some of each kind, the ordinary ones too:
 * without those it only learns who was writing.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { registerHooks } from "node:module"

const ROOT = new URL("../../", import.meta.url)
registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith("@/")) return next(name, context)
    const url = new URL(name.slice(2), ROOT)
    return next(existsSync(url) ? url.href : `${url.href}.ts`, context)
  },
})
const { BUCKETS, bucketsOf } = await import("@/lib/likeness")
const { SMALL } = await import("@/lib/plain-words")
const { enoughFor, inPhrases, listenTo } = await import("@/lib/sounds-serious")

const voices = JSON.parse(readFileSync(new URL("examples.json", import.meta.url), "utf8"))
const examples = voices.flatMap(({ voice, ...kinds }) =>
  Object.entries(kinds).flatMap(([kind, texts]) =>
    texts.map((text) => {
      const heard = listenTo(text)
      return { voice, kind, text, buckets: bucketsOf(heard.rest, SMALL), enough: enoughFor(heard), phrase: inPhrases(heard) !== null }
    }),
  ),
)

const ROUNDS = 300
const PACE = 12
const FORGET = 1e-5

/** Logistic regression: all examples at once, a little further downhill each round. `is` says which ones it's about. Both kinds count the same, however many there are. */
function learn(from, is) {
  const weights = new Float64Array(BUCKETS)
  const speed = new Float64Array(BUCKETS)
  let [bias, biasSpeed] = [0, 0]
  const yes = from.filter(is).length
  for (let round = 0; round < ROUNDS; round++) {
    const slope = weights.map((weight) => FORGET * weight)
    let biasSlope = 0
    for (const example of from) {
      const { buckets } = example
      const part = 1 / Math.sqrt(buckets.length || 1)
      const sum = buckets.reduce((total, bucket) => total + weights[bucket], 0) * part + bias
      const off = (1 / (1 + Math.exp(-sum)) - (is(example) ? 1 : 0)) / (2 * (is(example) ? yes : from.length - yes))
      for (const bucket of buckets) slope[bucket] += off * part
      biasSlope += off
    }
    weights.forEach((_, bucket) => {
      speed[bucket] = 0.9 * speed[bucket] - PACE * slope[bucket]
      weights[bucket] += speed[bucket]
    })
    biasSpeed = 0.9 * biasSpeed - 0.1 * PACE * biasSlope
    bias += biasSpeed
  }
  return { weights, bias }
}

/** As signed bytes, which is all it takes. */
function small({ weights, bias }) {
  const scale = Math.max(...weights.map(Math.abs)) / 127
  const bytes = Int8Array.from(weights, (weight) => Math.round(weight / scale))
  return { weights: Buffer.from(bytes.buffer).toString("base64"), scale: Number(scale.toPrecision(5)), bias: Number(bias.toPrecision(5)) }
}

const isSerious = ({ kind }) => kind !== "ordinary"
const isAboutThemselves = ({ kind }) => kind === "self"
const sorted = (list) => list.filter(({ kind }) => kind === "self" || kind === "other")
const teach = (from) => ({ serious: small(learn(from, isSerious)), themselves: small(learn(sorted(from), isAboutThemselves)) })

if (process.argv.includes("--save")) {
  const learned = Object.entries(teach(examples)).map(([name, { weights, scale, bias }]) => `  ${name}: { scale: ${scale}, bias: ${bias}, weights: "${weights}" },\n`)
  writeFileSync(
    new URL("lib/learned-likeness.ts", ROOT),
    `/** Written by scripts/serious-prayers/train.mjs, from the made-up prayers beside it. Not to be changed by hand. */\nexport const LEARNED = {\n${learned.join("")}}\n`,
  )
  console.log(`Learned from ${examples.length} examples in ${voices.length} voices, and wrote lib/learned-likeness.ts.`)
} else {
  const { Likeness } = await import("@/lib/likeness")
  const heard = voices.flatMap(({ voice }) => {
    const { serious, themselves } = teach(examples.filter((one) => one.voice !== voice))
    const [likeSerious, likeThemselves] = [new Likeness(serious), new Likeness(themselves)]
    return examples
      .filter((one) => one.voice === voice)
      .map((one) => ({ ...one, likeness: likeSerious.of(one.buckets), self: likeThemselves.of(one.buckets) > 0 }))
  })
  /** With `more`, as if it had to be that much more alike, or less. */
  const found = (one, more = 0) => one.phrase || one.likeness > one.enough + more
  const share = (list, is) => `${Math.round((100 * list.filter(is).length) / list.length)}%`
  const table = (list) => ({
    "serious, found by a phrase": share(list.filter(isSerious), (one) => one.phrase),
    "by likeness": share(list.filter(isSerious), (one) => one.likeness > one.enough),
    "by either": share(list.filter(isSerious), (one) => found(one)),
    "ordinary, shows help for": share(list.filter((one) => !isSerious(one)), (one) => found(one)),
    "right number on top": share(sorted(list), (one) => one.self === isAboutThemselves(one)),
  })
  console.table(Object.fromEntries([...voices.map(({ voice }) => [voice, table(heard.filter((one) => one.voice === voice))]), ["all of them", table(heard)]]))
  for (const more of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) {
    const would = (one) => found(one, more)
    const than = more === 0 ? "as it is" : `${Math.abs(more)} ${more > 0 ? "stricter" : "less strict"}`
    console.log(`${than}: ${share(heard.filter(isSerious), would)} of the serious ones, ${share(heard.filter((one) => !isSerious(one)), would)} of the ordinary ones`)
  }
  if (process.argv.includes("--missed")) for (const one of heard) if (isSerious(one) !== found(one)) console.log(`${isSerious(one) ? "MISSED " : "WRONGLY"} ${one.voice}: ${one.text}`)
}
