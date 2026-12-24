import { cn } from "@/lib/utils"

const TONES = {
  plain: "bg-muted text-foreground",
  cream: "bg-secondary text-foreground",
  youth: "bg-river text-foreground",
  ya: "bg-leather text-foreground",
  core: "bg-foreground text-primary",
  present: "bg-leaf text-foreground",
  /** Signed up, not here yet. */
  expected: "border-2 border-dashed border-foreground bg-card text-foreground !py-0",
  new: "bg-primary text-foreground",
} as const

export type TagTone = keyof typeof TONES

export function Tag({ tone = "plain", className, children }: { tone?: TagTone; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-sm px-1.5 py-0.5 text-xs font-extrabold leading-4",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Core, Youth or YA. Core wins, as on the retreat list. */
export function GroupTag({ group, core }: { group: "youth" | "ya" | "kids" | null | undefined; core?: boolean }) {
  if (core) return <Tag tone="core">Core</Tag>
  if (group === "youth") return <Tag tone="youth">Youth</Tag>
  if (group === "ya") return <Tag tone="ya">YA</Tag>
  if (group === "kids") return <Tag>Under 12</Tag>
  return null
}
