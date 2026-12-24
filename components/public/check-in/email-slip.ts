const SLIPS: [RegExp, string][] = [
  [/^(gmail|gmial|gmai|gamil|gmal|gnail|gmaill|gemail)(\.(com|con|cm|co|om|comm)?)?$/, "gmail.com"],
  [/^(yahoo|yaho|yahooo|yhoo)(\.(com|con|cm|co|om|comm)?)?$/, "yahoo.com"],
  [/^(hotmail|outlook|icloud)(\.(con|cm|co|om|comm)?)?$/, "$1.com"],
]

/** 'juan@gmail' or 'juan@gmial.com' as they most likely meant it. Null when it looks fine. */
export function emailSlip(text: string): string | null {
  const [name, domain, more] = text.trim().toLowerCase().split("@")
  if (!name || !domain || more !== undefined) return null
  for (const [pattern, meant] of SLIPS) {
    if (!pattern.test(domain)) continue
    const fixed = domain.replace(pattern, meant)
    return fixed === domain ? null : `${name}@${fixed}`
  }
  return null
}
