/** How far apart two words are: a letter too many, one too few or another one is a slip. So are two that changed places, the likeliest of all. `another` is how much it says that one letter is there for another. */
export function slips(a: string, b: string, another: (a: string, b: string) => number = () => 1): number {
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, i) => i)]
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i]
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : another(a[i - 1], b[j - 1])))
      if (a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 0.9)
    }
  }
  return rows[a.length][b.length]
}
