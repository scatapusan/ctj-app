/** A phone's clock is corrected by a second or two now and then. That's nothing. */
const CORRECTED_MS = 60_000

/** How long ago that was, by this phone's clock. When somebody has put the clock back since, nobody can say, and then it's forever ago: what closes by itself should close. */
export function timeSince(at: number): number {
  const passed = Date.now() - at
  return passed < -CORRECTED_MS ? Infinity : Math.max(passed, 0)
}
