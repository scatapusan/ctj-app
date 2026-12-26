/** As big as fits a full screen. It's read out at arm's length, or from a laptop across the room. */
export function asBigAsFits({ length }: string): string {
  if (length <= 75) return "text-[clamp(2.5rem,5.6vw,4.5rem)] leading-[1.12]"
  if (length <= 150) return "text-[clamp(2rem,4.6vw,3.75rem)] leading-[1.18]"
  if (length <= 300) return "text-[clamp(1.5rem,3.4vw,2.75rem)] leading-[1.3]"
  return "text-[clamp(1.25rem,2.4vw,2rem)] leading-[1.4]"
}
